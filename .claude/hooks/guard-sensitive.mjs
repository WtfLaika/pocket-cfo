#!/usr/bin/env node
/**
 * PreToolUse guard for sensitive data (env files, keys, credentials).
 *
 * Layers (the static permission rules in .claude/settings.json back this up):
 *   1. File tools (Read/Edit/Write/NotebookEdit/Grep/Glob): block sensitive paths after
 *      resolving "..", "~" and symlinks, so a rewritten path cannot dodge the check.
 *   2. Edit/Write content: block text that looks like a real secret before it lands in a file.
 *   3. Bash: the command is split into simple commands (on ; && || | & newline, $( ) and
 *      backticks) and every part is judged on its own, so a harmless first word cannot
 *      excuse the rest. `bash -c "..."` and `eval` are analysed recursively. Shell globs are
 *      expanded in a "could this match a secret file?" sense (.env*, .e?v, .en[v], *.pem ...).
 *   4. Grep: content searches for secret-like text must be restricted by `type` or `glob`.
 *   5. The guard protects itself: touching .claude/settings*.json, .claude/hooks or .husky
 *      from the shell or the edit tools needs approval.
 *
 * Decisions: "deny" is final, "ask" prompts the user. JSON on stdout with exit 0 is the
 * decision channel. A crash exits 2 (block). settings.json sets onFailure: "block" so a
 * missing node or a syntax error also blocks.
 *
 * Known limit: this is pattern matching. Values built at run time (`cat $(printf '.%s' env)`)
 * or hidden inside a script file cannot be seen. For hard enforcement use the OS sandbox
 * (sandbox.filesystem.denyRead).
 *
 * Denials are appended to .claude/logs/security-audit.log (tool + reason only, never contents).
 */
import { appendFileSync, existsSync, mkdirSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';

const real = (p) => {
  try {
    return realpathSync(p);
  } catch {
    return p;
  }
};
const slash = (p) => p.replaceAll('\\', '/');

// Resolved once so symlinked project / home directories compare correctly.
const PROJECT_DIR = slash(real(process.env.CLAUDE_PROJECT_DIR || process.cwd()));
const HOME = slash(real(homedir()));

// ---------------------------------------------------------------- sensitive paths

/** Env-like files that hold no secrets. Single source of truth for every check below. */
const SAFE_ENV_TEMPLATES = /^\.env\.(example|sample|template|dist)$/i;

function sensitiveBasename(name) {
  const n = name.toLowerCase();
  if (n === '.env' || (n.startsWith('.env.') && !SAFE_ENV_TEMPLATES.test(n))) {
    return 'environment file';
  }
  if (/\.(pem|key|p8|p12|pfx|jks|keystore|mobileprovision|cer|crt|der)$/.test(n)) {
    return 'key / certificate / keystore';
  }
  if (/^(id_rsa|id_dsa|id_ecdsa|id_ed25519)(\.pub)?$/.test(n)) return 'SSH key';
  if (/^(google-services\.json|googleservice-info\.plist)$/.test(n)) return 'Firebase config';
  if (/^(credentials|secrets?|service-account.*|serviceaccount.*)\.(json|ya?ml|toml)$/.test(n)) {
    return 'credentials file';
  }
  if (/^\.(netrc|npmrc|pgpass|git-credentials|htpasswd)$/.test(n)) return 'credential store';
  return null;
}

function sensitivePath(abs) {
  const p = slash(abs);
  if (p.startsWith(HOME + '/')) {
    const rel = p.slice(HOME.length + 1);
    if (/^\.(ssh|aws|gnupg|kube|docker|azure)(\/|$)/.test(rel)) return 'home credential directory';
    if (/^\.config\/(gh|gcloud|railway|expo|op)(\/|$)/.test(rel)) return 'CLI credential directory';
    if (/^\.(railway|expo|eas)(\/|$)/.test(rel)) return 'CLI credential directory';
    if (/^Library\/Keychains(\/|$)/.test(rel)) return 'keychain';
    if (/^\.claude\/(\.credentials\.json|settings(\.local)?\.json)$/.test(rel)) {
      return 'Claude Code credentials / user settings';
    }
  }
  if (/\/\.git\/config$/.test(p)) return 'git config (may embed tokens)';
  return sensitiveBasename(basename(p));
}

/** Files that control this guard. Reads are fine, writes need the user. */
function guardFile(abs) {
  const p = slash(abs);
  return (
    p === `${PROJECT_DIR}/.claude/settings.json` ||
    p === `${PROJECT_DIR}/.claude/settings.local.json` ||
    p.startsWith(`${PROJECT_DIR}/.claude/hooks/`) ||
    p === `${HOME}/.claude/settings.json` ||
    p.startsWith(`${PROJECT_DIR}/.husky/`)
  );
}

function resolveReal(p) {
  let abs = p.startsWith('~') ? join(HOME, p.slice(1)) : p;
  abs = isAbsolute(abs) ? resolve(abs) : resolve(PROJECT_DIR, abs);
  // Follow symlinks, also for not-yet-existing files via the nearest existing parent.
  let probe = abs;
  const tail = [];
  while (!existsSync(probe) && dirname(probe) !== probe) {
    tail.unshift(basename(probe));
    probe = dirname(probe);
  }
  try {
    return join(realpathSync(probe), ...tail);
  } catch {
    return abs;
  }
}

// ---------------------------------------------------------------- secret content

const SECRET_PATTERNS = [
  ['private key block', /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY(?: BLOCK)?-----/],
  ['AWS access key id', /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/],
  ['Anthropic API key', /\bsk-ant-[A-Za-z0-9_-]{20,}/],
  ['OpenAI-style API key', /\bsk-[A-Za-z0-9]{32,}\b/],
  ['GitHub token', /\b(?:ghp|gho|ghu|ghs|ghr|github_pat)_[A-Za-z0-9_]{30,}/],
  ['Google OAuth client secret', /\bGOCSPX-[A-Za-z0-9_-]{20,}/],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['Slack token', /\bxox[abprs]-[A-Za-z0-9-]{20,}/],
  ['Stripe secret key', /\b(?:sk|rk)_live_[A-Za-z0-9]{20,}/],
  ['Expo / EAS token', /\b(?:expo|eas)[_-]?(?:token|access[_-]?token)\s*[:=]\s*['"]?[A-Za-z0-9_-]{30,}/i],
  ['JWT', /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/],
];

/** scheme://user:pass@host with a non-local host. */
function remoteCredentialUrl(text) {
  const re = /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|rediss|amqps?):\/\/[^\s:@/'"]+:[^\s@/'"]+@([^\s/:'"]+)/gi;
  for (const m of text.matchAll(re)) {
    const host = m[1].toLowerCase();
    if (!/^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|postgres|redis|db|host\.docker\.internal)$/.test(host)) {
      return `connection string with credentials for host "${host}"`;
    }
  }
  return null;
}

function findSecret(text) {
  if (!text) return null;
  for (const [label, re] of SECRET_PATTERNS) if (re.test(text)) return label;
  return remoteCredentialUrl(text);
}

// ---------------------------------------------------------------- decisions

let decision = null; // { kind: 'deny' | 'ask', reason }
const deny = (reason) => {
  decision = { kind: 'deny', reason };
};
const ask = (reason) => {
  if (!decision) decision = { kind: 'ask', reason };
};
const denied = () => decision?.kind === 'deny';

function checkPath(raw, { write }) {
  if (typeof raw !== 'string' || raw === '') return;
  const abs = resolveReal(raw);
  const why = sensitivePath(abs);
  if (why) {
    deny(
      `${write ? 'Modifying' : 'Reading'} ${why} (${basename(abs)}) is blocked. Use the *.example template or ask the user to handle the secret.`,
    );
    return;
  }
  if (write && guardFile(abs)) {
    ask(`${basename(abs)} controls the agent security guard; changing it needs your approval.`);
  }
}

// ---------------------------------------------------------------- globs

/** Names a glob could expand to. Dotfile candidates only match globs that start with ".". */
const DOT_CANDIDATES = ['.env', '.env.local', '.env.production', '.env.development', '.env.staging', '.env.test'];
const FILE_CANDIDATES = ['x.pem', 'x.key', 'x.p8', 'x.p12', 'x.pfx', 'x.jks', 'x.keystore', 'id_rsa', 'id_ed25519'];

function expandBraces(s, depth = 0) {
  const m = s.match(/^(.*?)\{([^{}]*,[^{}]*)\}(.*)$/s);
  if (!m || depth > 3) return [s];
  return m[2]
    .split(',')
    .flatMap((alt) => expandBraces(m[1] + alt + m[3], depth + 1))
    .slice(0, 64);
}

function globToRegExp(g) {
  let out = '^';
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === '*') out += '[^/]*';
    else if (c === '?') out += '[^/]';
    else if (c === '[') {
      const j = g.indexOf(']', i + 2);
      if (j < 0) {
        out += '\\[';
        continue;
      }
      let body = g.slice(i + 1, j);
      if (body[0] === '!') body = '^' + body.slice(1);
      out += '[' + body.replaceAll('\\', '\\\\') + ']';
      i = j;
    } else out += c.replace(/[.+^${}()|\\\]]/g, '\\$&');
  }
  return new RegExp(out + '$');
}

/** True when a shell glob (or brace list) could expand to a secret file. */
function globCouldMatchSecret(token) {
  for (const alt of expandBraces(token)) {
    const base = alt.slice(alt.lastIndexOf('/') + 1);
    if (!/[*?[]/.test(base)) {
      // A brace list such as {.env,x} expands to plain names.
      if (alt !== token && sensitiveBasename(base)) return true;
      continue;
    }
    let re;
    try {
      re = globToRegExp(base);
    } catch {
      continue;
    }
    if (base.startsWith('.') && DOT_CANDIDATES.some((c) => re.test(c))) return true;
    const literal = base.replace(/[*?[\]{}]/g, '').length;
    if (literal >= 3 && FILE_CANDIDATES.some((c) => re.test(c))) return true;
  }
  return false;
}

function checkGlobArg(value) {
  if (typeof value !== 'string' || value === '') return;
  if (globCouldMatchSecret(value)) {
    deny(`Searching for secret files (${value}) is blocked.`);
    return;
  }
  const hit = value.match(/(^|\/)\.env[\w*?.{},-]*$|\*?\.(pem|p8|p12|jks|keystore)\b|id_(rsa|ed25519)|google-services|GoogleService-Info|\.ssh|\.aws/i);
  if (hit && !SAFE_ENV_TEMPLATES.test(basename(value))) {
    deny(`Searching for secret files (${value}) is blocked.`);
  }
}

// ---------------------------------------------------------------- bash analysis

/** Literal mentions of sensitive files anywhere in the command. */
const ENV_REF = /(^|[\s'"=:/\\<>({,])(\.env(?:\.[\w.-]*)?)(?=$|[\s'";|&)<>\\*?[{])/g;
const BASH_REFS = [
  [/(^|[\s'"=:/])~?\/?\.(ssh|aws|gnupg|kube)(\/|\b)/g, 'home credential directory'],
  [/\.config\/(gh|gcloud|railway|expo)\b/g, 'CLI credential directory'],
  [/(^|[\s'"/])\.(netrc|npmrc|pgpass|git-credentials)\b/g, 'credential store'],
  [/\.(pem|p8|p12|pfx|jks|keystore|mobileprovision)(?=$|[\s'";|&)*?[])/gi, 'key / certificate / keystore'],
  [/\bid_(rsa|dsa|ecdsa|ed25519)\b/g, 'SSH key'],
  [/\b(google-services\.json|GoogleService-Info\.plist)\b/gi, 'Firebase config'],
  [/(^|[\s'"/])(credentials|service-account[\w-]*)\.json\b/gi, 'credentials file'],
  [/Library\/Keychains/g, 'keychain'],
];

const BASH_DENY_RAW = [
  [/\bsecurity\s+(find-(generic|internet)-password|dump-keychain|export)\b/, 'macOS keychain access'],
  [/\bcat\s+\/proc\/[^\s]*environ\b/, 'reading process environment'],
  [/\b(eas|expo)\s+credentials\b/, 'EAS credentials'],
];

const WRAPPERS = new Set(['sudo', 'command', 'exec', 'nohup', 'nice', 'time', 'builtin', 'xargs', 'stdbuf', 'setsid', 'caffeinate']);
const KEYWORDS = new Set(['if', 'then', 'do', 'else', 'elif', 'while', 'until', '!', '{', '}', 'function']);
const SHELLS = new Set(['bash', 'sh', 'zsh', 'dash', 'ksh', 'eval']);
const READONLY = new Set(['cat', 'ls', 'head', 'tail', 'wc', 'jq', 'grep', 'rg', 'diff', 'stat', 'file', 'pwd', 'which', 'tree']);
const READONLY_GIT = new Set(['diff', 'status', 'log', 'show', 'branch', 'rev-parse']);
const NETWORK = new Set(['curl', 'wget', 'nc', 'ncat', 'netcat', 'scp', 'rsync', 'sftp', 'ftp']);
const FILE_READERS = new Set(['cat', 'less', 'more', 'head', 'tail', 'cp', 'mv', 'rm', 'scp', 'base64', 'openssl', 'xxd', 'strings', 'tar', 'zip', 'open', 'source', '.', 'code']);
const INTERPRETERS = new Set(['node', 'bun', 'deno', 'python', 'python3', 'ruby', 'perl']);

/** Simple-command boundaries. Quotes are NOT honoured on purpose: over-splitting is safe. */
function splitCommands(cmd) {
  return cmd
    .split(/\n|;|&&|\|\||\||&|\$\(|`|\(|\)/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Command name and arguments of one simple command, skipping assignments and wrappers. */
function commandInfo(seg) {
  const t = seg.split(/\s+/).filter(Boolean);
  let i = 0;
  let afterWrapper = false;
  while (i < t.length) {
    const w = t[i];
    if (/^[A-Za-z_]\w*=/.test(w) || KEYWORDS.has(w)) {
      i++;
    } else if (WRAPPERS.has(w)) {
      i++;
      afterWrapper = true;
    } else if (basename(w) === 'env') {
      i++;
      while (i < t.length && (t[i].startsWith('-') || /^[A-Za-z_]\w*=/.test(t[i]))) i++;
      if (i >= t.length) return { name: 'env', args: [] }; // bare `env` dumps the environment
    } else if (afterWrapper && w.startsWith('-')) {
      i++;
    } else {
      break;
    }
  }
  return { name: basename(t[i] ?? ''), args: t.slice(i + 1) };
}

function parseGit(args) {
  let i = 0;
  while (i < args.length) {
    const a = args[i];
    if (a === '-C' || a === '-c' || a === '--git-dir' || a === '--work-tree') i += 2;
    else if (a.startsWith('-')) i++;
    else break;
  }
  return { sub: args[i], rest: args.slice(i + 1) };
}

const stripQuotes = (s) => s.replace(/^['"]+|['"]+$/g, '');

function isBroadDeleteTarget(t) {
  const x = stripQuotes(t);
  return /^(\/|\/\*|~\/?|\$HOME\/?|\.\.?\/?|\.\/\*|\*|\.git\/?|.*\/\.git\/?|\.\.\/.*)$/.test(x);
}

function checkSegment(seg, depth) {
  const { name, args } = commandInfo(seg);
  if (!name) return;
  const flags = args.filter((a) => a.startsWith('-'));
  const positional = args.filter((a) => !a.startsWith('-'));

  // Environment dumps.
  if (
    name === 'printenv' ||
    name === 'env' ||
    (name === 'set' && args.length === 0) ||
    (name === 'export' && flags.includes('-p')) ||
    ((name === 'declare' || name === 'typeset') && flags.some((f) => /^-\w*[xp]/.test(f))) ||
    (name === 'compgen' && flags.includes('-e'))
  ) {
    deny('Blocked: dumping environment variables.');
    return;
  }

  // Shells: look inside `bash -c "..."` / `eval "..."`.
  if (SHELLS.has(name) && depth < 3) {
    let inner = '';
    if (name === 'eval') inner = args.join(' ');
    else {
      const idx = args.findIndex((a) => /^-\w*c$/.test(a));
      if (idx >= 0) inner = args.slice(idx + 1).join(' ');
    }
    inner = stripQuotes(inner.trim());
    if (inner) checkBash(inner, depth + 1);
    if (denied()) return;
  }

  // Secret-file arguments for readers (".key" is too common in code to match globally).
  if (FILE_READERS.has(name)) {
    for (const a of positional) {
      if (/\.key$/i.test(stripQuotes(a))) {
        deny('Command touches a sensitive path (key / certificate / keystore). Reading, copying or deleting it from the shell is blocked.');
        return;
      }
    }
  }

  switch (name) {
    case 'git': {
      const { sub, rest } = parseGit(args);
      const rflags = rest.filter((a) => a.startsWith('-'));
      if (sub === 'add' || sub === 'stage') {
        for (const t of rest.filter((a) => !a.startsWith('-'))) {
          if (sensitiveBasename(basename(stripQuotes(t)))) {
            deny('Blocked: staging a secret file for commit.');
            return;
          }
        }
        if (rflags.some((f) => f === '-f' || f === '--force')) ask('Needs approval: force-adding files bypasses .gitignore (could commit secrets).');
      } else if (sub === 'commit') {
        if (rflags.some((f) => f === '--no-verify' || /^-[a-zA-Z]*n[a-zA-Z]*$/.test(f))) {
          ask('Needs approval: skipping the pre-commit hook (lint-staged).');
        }
      } else if (sub === 'push') {
        if (rest.some((a) => /^(--force(-with-lease)?(=.*)?|-f|--delete|\+\S+)$/.test(a))) {
          ask('Needs approval: force push or remote delete rewrites remote history.');
        }
      } else if (sub === 'clean') {
        if (rflags.some((f) => /^-[a-zA-Z]*[xX]/.test(f))) ask('Needs approval: git clean -x deletes ignored files such as .env and keystores.');
      } else if (sub === 'reset' && rest.includes('--hard')) {
        ask('Needs approval: git reset --hard discards uncommitted work.');
      } else if ((sub === 'checkout' && rest.includes('--') && rest.includes('.')) || (sub === 'restore' && rest.includes('.'))) {
        ask('Needs approval: discards uncommitted work.');
      } else if (sub === 'stash' && /^(drop|clear)$/.test(rest[0] ?? '')) {
        ask('Needs approval: discards stashed work.');
      } else if (sub === 'filter-branch' || sub === 'filter-repo') {
        ask('Needs approval: rewrites history.');
      } else if (sub === 'config' && rest.some((a) => /^(--global|--system)$/.test(a) || /^core\.hookspath$/i.test(a))) {
        ask('Needs approval: changes git configuration or the hooks path.');
      }
      break;
    }
    case 'rm':
      if (flags.some((f) => /^-\w*[rR]/.test(f) || f === '--recursive') && positional.some(isBroadDeleteTarget)) {
        ask('Needs approval: recursive delete of a broad or critical path.');
      }
      break;
    case 'docker':
    case 'docker-compose':
      if (
        (args.includes('down') && flags.some((f) => /^(-\w*v|--volumes)$/.test(f))) ||
        (args[0] === 'volume' && /^(rm|prune)$/.test(args[1] ?? '')) ||
        (args[0] === 'system' && args[1] === 'prune')
      ) {
        ask('Needs approval: deletes Docker volumes (local database data).');
      }
      break;
    case 'railway':
      if (/^(variables|variable|vars)$/.test(args[0] ?? '') && !flags.includes('--set')) {
        deny('Blocked: listing Railway variables prints production secrets.');
        return;
      }
      if (/^(up|run|ssh|shell|connect|delete|down|redeploy)$/.test(args[0] ?? '')) {
        ask('Needs approval: Railway command that touches deployed infrastructure.');
      }
      break;
    case 'gh':
      if ((args[0] === 'auth' && args[1] === 'token') || flags.includes('--show-token')) {
        deny('Blocked: printing a GitHub token.');
        return;
      }
      break;
    case 'chmod':
    case 'chown':
      if (/\.claude|\.husky|\.git\/hooks/.test(seg)) ask('Needs approval: changes permissions on guard / hook files.');
      break;
    default:
      break;
  }

  if (/\bprisma\s+(migrate\s+reset|db\s+push\b[^\n]*--force-reset|db\s+execute)\b/.test(seg)) {
    ask('Needs approval: destructive Prisma database command.');
  }
  if (NETWORK.has(name)) ask('Needs approval: network transfer could send data off this machine.');
  if (name === 'shred' || name === 'srm') ask('Needs approval: secure delete.');
  return name;
}

/** Mentions of the files that control this guard. */
const GUARD_MENTION =
  /\.claude\/(settings(\.local)?\.json|hooks(\/|\b))|(^|[\s;&|(])(cd|pushd)\s+[^;&|\n]*\.claude(\/hooks)?\/?(?=\s|;|&|\||$)|\.husky(\/|\b)|\.git\/hooks/;

const GUARD_TEST_RUN = /^node\s+--test\s+\.claude\/hooks\/[\w.-]+\.test\.mjs$/;

function isReadonlyCommand(command) {
  const cleaned = command.replace(/\d*>&\d+|\d*>\s*\/dev\/null/g, '');
  if (/>|\btee\b|\b(sed|perl)\s+-\w*i/.test(cleaned)) return false;
  return splitCommands(cleaned).every((seg) => {
    const { name, args } = commandInfo(seg);
    if (name === 'git') return READONLY_GIT.has(parseGit(args).sub);
    return READONLY.has(name);
  });
}

function checkBash(command, depth = 0) {
  if (typeof command !== 'string' || command.trim() === '') return;

  // 1. Literal mentions of sensitive files.
  for (const m of command.matchAll(ENV_REF)) {
    if (!SAFE_ENV_TEMPLATES.test(m[2])) {
      deny('Command touches a sensitive path (environment file). Reading, copying, deleting or editing it from the shell is blocked.');
      return;
    }
  }
  for (const [re, label] of BASH_REFS) {
    if (re.test(command)) {
      deny(`Command touches a sensitive path (${label}). Reading, copying, deleting or editing it from the shell is blocked.`);
      return;
    }
    re.lastIndex = 0;
  }

  // 2. Globs that could expand to a secret file (.env*, .e?v, .en[v], .*, *.pem, {.env,x}).
  for (const tok of command.split(/[\s;&|<>()'"`=:]+/)) {
    if (/[*?[{]/.test(tok) && globCouldMatchSecret(tok)) {
      deny(`Glob "${tok}" could expand to a secret file and is blocked.`);
      return;
    }
  }

  // 3. Always-blocked commands, and secrets inlined in the command.
  for (const [re, label] of BASH_DENY_RAW) {
    if (re.test(command)) {
      deny(`Blocked: ${label}.`);
      return;
    }
  }
  const secret = findSecret(command);
  if (secret) {
    deny(`Command contains what looks like a ${secret}. Use an environment variable instead of inlining it.`);
    return;
  }

  // 4. Judge every simple command on its own.
  const names = [];
  for (const seg of splitCommands(command)) {
    names.push(checkSegment(seg, depth));
    if (denied()) return;
  }
  // Checked on the whole command: script text often contains parentheses that split segments.
  if (names.some((n) => INTERPRETERS.has(n)) && /process\.env\b|os\.environ|\bENV\[|\$ENV\{|Deno\.env/.test(command)) {
    ask('Needs approval: script reads environment variables (may print secrets).');
  }

  // 5. Destructive SQL, only when a SQL client is involved (prose in commit messages is fine).
  if (
    /\b(drop\s+(database|schema|table)|truncate\s+(table\s+)?\w+|flush(all|db))\b/i.test(command) &&
    /\b(psql|pgcli|mysql|mariadb|sqlite3|pg_restore|redis-cli|prisma)\b/.test(command)
  ) {
    ask('Needs approval: destructive SQL / Redis command.');
  }

  // 6. Tampering with the guard itself, unless the whole command is read-only
  //    (or just runs the guard's own test file).
  if (GUARD_MENTION.test(command) && !isReadonlyCommand(command) && !GUARD_TEST_RUN.test(command.trim())) {
    ask('Needs approval: touches the files that control this security guard.');
  }
}

// ---------------------------------------------------------------- grep

const SECRETISH = /(secret|passw(or)?d|token|api[_-]?key|private[_ -]?key|credential|BEGIN [A-Z ]*KEY|DATABASE_URL|REDIS_URL|JWT_)/i;

function checkGrep(ti) {
  if (ti.path) checkPath(ti.path, { write: false });
  checkGlobArg(ti.glob);
  // A content search for secret-like text across every file type could return lines from
  // .env / key files if ignore rules do not hide them. Restricting by type or glob rules that out.
  if (!decision && ti.output_mode === 'content' && SECRETISH.test(ti.pattern ?? '') && !ti.glob && !ti.type) {
    deny('Content search for secret-like text must be restricted: add `type` (e.g. "ts") or a `glob` (e.g. "*.ts") so env and key files cannot be matched.');
  }
}

// ---------------------------------------------------------------- main

function audit(input) {
  if (process.env.SECURITY_GUARD_NO_AUDIT) return;
  try {
    const dir = join(PROJECT_DIR, '.claude', 'logs');
    mkdirSync(dir, { recursive: true });
    const target = input.tool_input?.file_path || input.tool_input?.path || input.tool_input?.notebook_path || '';
    appendFileSync(
      join(dir, 'security-audit.log'),
      `${new Date().toISOString()}\t${decision.kind}\t${input.tool_name}\t${basename(String(target))}\t${decision.reason}\n`,
    );
  } catch {
    // logging must never break the guard
  }
}

async function readStdin() {
  const chunks = [];
  for await (const c of process.stdin) chunks.push(c);
  return Buffer.concat(chunks).toString('utf8');
}

try {
  const input = JSON.parse(await readStdin());
  const tool = input.tool_name ?? '';
  const ti = input.tool_input ?? {};

  switch (tool) {
    case 'Read':
      checkPath(ti.file_path, { write: false });
      break;
    case 'Edit':
    case 'Write':
    case 'MultiEdit':
    case 'NotebookEdit': {
      checkPath(ti.file_path ?? ti.notebook_path, { write: true });
      const text = [ti.content, ti.new_string, ti.new_source, ...(ti.edits ?? []).map((e) => e.new_string)]
        .filter((s) => typeof s === 'string')
        .join('\n');
      const secret = findSecret(text);
      if (secret) {
        deny(`The content looks like a ${secret}. Keep secrets in untracked .env files / the host's secret store, never in source.`);
      }
      break;
    }
    case 'Grep':
      checkGrep(ti);
      break;
    case 'Glob':
      if (ti.path) checkPath(ti.path, { write: false });
      checkGlobArg(ti.pattern);
      break;
    case 'Bash':
    case 'PowerShell':
      checkBash(ti.command);
      break;
    default:
      // MCP tools are governed by permissions.deny / ask in settings.json.
      break;
  }

  if (decision) {
    if (decision.kind === 'deny') audit(input);
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'PreToolUse',
          permissionDecision: decision.kind,
          permissionDecisionReason: `[security-guard] ${decision.reason}`,
        },
      }),
    );
  }
  process.exit(0);
} catch (err) {
  process.stderr.write(`[security-guard] internal error, blocking for safety: ${err?.message ?? err}\n`);
  process.exit(2);
}
