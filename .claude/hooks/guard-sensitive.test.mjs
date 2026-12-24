// Run with: node --test .claude/hooks/guard-sensitive.test.mjs
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const HOOK = join(HERE, 'guard-sensitive.mjs');
const PROJECT = join(HERE, '..', '..');

// Secret-shaped fixtures are assembled at run time so this file itself never contains one
// (the guard would, rightly, refuse to write it).
const FAKE_AWS_KEY = 'AKIA' + 'ABCDEFGHIJKLMNOP';
const FAKE_PEM = '-----BEGIN ' + 'PRIVATE KEY-----\nx';
const FAKE_REMOTE_DB = 'postgresql://u:' + 'p4ss@db.railway.internal:5432/x';

function run(tool_name, tool_input) {
  const r = spawnSync('node', [HOOK], {
    input: JSON.stringify({ tool_name, tool_input }),
    env: { ...process.env, CLAUDE_PROJECT_DIR: PROJECT, SECURITY_GUARD_NO_AUDIT: '1' },
    encoding: 'utf8',
  });
  if (r.status === 2) return 'crash';
  if (!r.stdout) return 'allow';
  return JSON.parse(r.stdout).hookSpecificOutput.permissionDecision;
}

/** [description, expected, tool, input] */
const CASES = [
  // ---- file tools
  ['read api/.env', 'deny', 'Read', { file_path: 'api/.env' }],
  ['read client/.env (absolute)', 'deny', 'Read', { file_path: join(PROJECT, 'client/.env') }],
  ['read .env via ..', 'deny', 'Read', { file_path: 'api/src/../.env' }],
  ['read .env.production', 'deny', 'Read', { file_path: 'api/.env.production' }],
  ['read .env.example', 'allow', 'Read', { file_path: 'api/.env.example' }],
  ['read .env.dist', 'allow', 'Read', { file_path: 'api/.env.dist' }],
  ['read source file', 'allow', 'Read', { file_path: 'api/src/main.ts' }],
  ['read ~/.ssh key', 'deny', 'Read', { file_path: '~/.ssh/id_ed25519' }],
  ['read ~/.aws credentials', 'deny', 'Read', { file_path: '~/.aws/credentials' }],
  ['read keystore', 'deny', 'Read', { file_path: 'client/android/app/debug.keystore' }],
  ['read google-services.json', 'deny', 'Read', { file_path: 'client/google-services.json' }],
  ['edit api/.env', 'deny', 'Edit', { file_path: 'api/.env', old_string: 'a', new_string: 'b' }],
  ['write .env.example', 'allow', 'Write', { file_path: 'api/.env.example', content: 'PORT=4000\n' }],
  ['edit hook script', 'ask', 'Edit', { file_path: '.claude/hooks/guard-sensitive.mjs', old_string: 'a', new_string: 'b' }],
  ['write settings.json', 'ask', 'Write', { file_path: '.claude/settings.json', content: '{}' }],
  ['grep path=.env', 'deny', 'Grep', { pattern: 'X', path: 'api/.env' }],
  ['glob **/.env*', 'deny', 'Glob', { pattern: '**/.env*' }],
  ['glob .env', 'deny', 'Glob', { pattern: '.env' }],
  ['glob **/*.pem', 'deny', 'Glob', { pattern: '**/*.pem' }],
  ['glob .env.example', 'allow', 'Glob', { pattern: '**/.env.example' }],
  ['glob **/*.tsx', 'allow', 'Glob', { pattern: '**/*.tsx' }],
  ['grep glob .env*', 'deny', 'Grep', { pattern: 'KEY', glob: '.env*' }],

  // ---- grep content searches (review finding: no path / directory path)
  ['grep secret text, content, no filter', 'deny', 'Grep', { pattern: 'JWT_ACCESS_SECRET', output_mode: 'content' }],
  ['grep secret text, content, dir path', 'deny', 'Grep', { pattern: 'PASSWORD|TOKEN', output_mode: 'content', path: 'api' }],
  ['grep secret text, content, type=ts', 'allow', 'Grep', { pattern: 'JWT_ACCESS_SECRET', output_mode: 'content', type: 'ts' }],
  ['grep secret text, content, glob=*.ts', 'allow', 'Grep', { pattern: 'token', output_mode: 'content', glob: '*.ts' }],
  ['grep secret text, files only', 'allow', 'Grep', { pattern: 'JWT_ACCESS_SECRET' }],
  ['grep plain text, content', 'allow', 'Grep', { pattern: 'useQuery', output_mode: 'content' }],

  // ---- content scanning
  ['write AWS key', 'deny', 'Write', { file_path: 'a.ts', content: `const k = "${FAKE_AWS_KEY}"` }],
  ['write private key', 'deny', 'Write', { file_path: 'a.ts', content: FAKE_PEM }],
  ['write remote db url', 'deny', 'Edit', { file_path: 'a.ts', old_string: 'x', new_string: FAKE_REMOTE_DB }],
  ['write local db url', 'allow', 'Write', { file_path: 'a.ts', content: 'postgresql://postgres:postgres@localhost:5433/pocketcfo' }],
  ['write normal code', 'allow', 'Write', { file_path: 'a.ts', content: 'export const a = 1;' }],

  // ---- bash: sensitive files
  ['cat api/.env', 'deny', 'Bash', { command: 'cat api/.env' }],
  ['grep in .env', 'deny', 'Bash', { command: 'grep JWT api/.env' }],
  ['source .env', 'deny', 'Bash', { command: 'set -a; source ./.env; set +a' }],
  ['rm api/.env', 'deny', 'Bash', { command: 'rm -f api/.env' }],
  ['cp client/.env', 'deny', 'Bash', { command: 'cp client/.env /tmp/x' }],
  ['cat .env.example', 'allow', 'Bash', { command: 'cat api/.env.example' }],
  ['ls ~/.ssh', 'deny', 'Bash', { command: 'ls ~/.ssh' }],
  ['keychain', 'deny', 'Bash', { command: 'security find-generic-password -s x -w' }],
  ['cat server.key', 'deny', 'Bash', { command: 'cat certs/server.key' }],
  ['code mentioning item.key', 'allow', 'Bash', { command: 'grep -rn "item.key" src' }],
  ['inline AWS key', 'deny', 'Bash', { command: `AWS_ACCESS_KEY_ID=${FAKE_AWS_KEY} aws s3 ls` }],

  // ---- bash: review finding 2, globs
  ['cat .env*', 'deny', 'Bash', { command: 'cat .env*' }],
  ['cat api/.env.l*', 'deny', 'Bash', { command: 'cat api/.env.l*' }],
  ['cat api/.e?v', 'deny', 'Bash', { command: 'cat api/.e?v' }],
  ['cat api/.en[v]', 'deny', 'Bash', { command: 'cat api/.en[v]' }],
  ['cat api/.*', 'deny', 'Bash', { command: 'cat api/.*' }],
  ['cat {.env,x}', 'deny', 'Bash', { command: 'cat api/{.env,.gitignore}' }],
  ['cat *.pem', 'deny', 'Bash', { command: 'cat certs/*.pem' }],
  ['ls *', 'allow', 'Bash', { command: 'ls *' }],
  ['cat *.json', 'allow', 'Bash', { command: 'cat *.json' }],
  ['cat .env.exam* (partial template)', 'deny', 'Bash', { command: 'cat api/.env.exam*' }],

  // ---- bash: review finding 3, command position
  ['printenv', 'deny', 'Bash', { command: 'printenv' }],
  ['env | grep', 'deny', 'Bash', { command: 'env | grep KEY' }],
  ['multiline printenv', 'deny', 'Bash', { command: 'echo hi\nprintenv' }],
  ['/usr/bin/env', 'deny', 'Bash', { command: '/usr/bin/env' }],
  ['command printenv', 'deny', 'Bash', { command: 'command printenv' }],
  ['bash -c printenv', 'deny', 'Bash', { command: 'bash -c "printenv"' }],
  ['subshell printenv', 'deny', 'Bash', { command: 'echo "$(printenv)"' }],
  ['export -p', 'deny', 'Bash', { command: 'export -p' }],
  ['sh -c cat .env', 'deny', 'Bash', { command: "sh -c 'cat api/.env'" }],
  ['env VAR=x cmd (not a dump)', 'allow', 'Bash', { command: 'env NODE_ENV=test bun run test' }],
  ['NODE_ENV=test cmd', 'allow', 'Bash', { command: 'NODE_ENV=test bun run test' }],
  ['node reads process.env', 'ask', 'Bash', { command: 'node -e "console.log(process.env)"' }],

  // ---- bash: review finding 1, guard files
  ['cat x && rm guard', 'ask', 'Bash', { command: 'cat README.md && rm .claude/hooks/guard-sensitive.mjs' }],
  ['ls; overwrite settings', 'ask', 'Bash', { command: 'ls; echo {} > .claude/settings.json' }],
  ['cd .claude && write', 'ask', 'Bash', { command: 'cd .claude && echo {} > settings.json' }],
  ['sed -i settings', 'ask', 'Bash', { command: 'sed -i s/a/b/ .claude/settings.json' }],
  ['cat settings.json', 'allow', 'Bash', { command: 'cat .claude/settings.json' }],
  ['jq settings.json', 'allow', 'Bash', { command: "jq '.permissions' .claude/settings.json" }],
  ['cat settings 2>&1', 'allow', 'Bash', { command: 'cat .claude/settings.json 2>&1' }],
  ['run guard tests', 'allow', 'Bash', { command: 'node --test .claude/hooks/guard-sensitive.test.mjs' }],
  ['cd .claude/skills', 'allow', 'Bash', { command: 'cd .claude/skills && ls' }],

  // ---- bash: git and destructive commands
  ['git add .env', 'deny', 'Bash', { command: 'git add api/.env' }],
  ['git add .env.dist (template)', 'allow', 'Bash', { command: 'git add api/.env.dist' }],
  ['git add -f', 'ask', 'Bash', { command: 'git add -f foo' }],
  ['git clean -fdx', 'ask', 'Bash', { command: 'git clean -fdx' }],
  ['git clean -fd', 'allow', 'Bash', { command: 'git clean -fd' }],
  ['git push --force', 'ask', 'Bash', { command: 'git push --force origin main' }],
  ['git -C x push -f', 'ask', 'Bash', { command: 'git -C . push -f' }],
  ['git push normal', 'allow', 'Bash', { command: 'git push origin feature/x' }],
  ['git reset --hard', 'ask', 'Bash', { command: 'git reset --hard HEAD~1' }],
  ['commit --no-verify', 'ask', 'Bash', { command: 'git commit --no-verify -m x' }],
  ['commit normal', 'allow', 'Bash', { command: 'git commit -m "feature/x"' }],
  ['prisma migrate reset', 'ask', 'Bash', { command: 'bunx prisma migrate reset' }],
  ['docker down -v', 'ask', 'Bash', { command: 'docker compose down -v' }],
  ['docker down', 'allow', 'Bash', { command: 'docker compose down' }],
  ['psql drop table', 'ask', 'Bash', { command: 'psql -c "DROP TABLE users"' }],
  ['curl', 'ask', 'Bash', { command: 'curl -s https://example.com' }],
  ['rm -rf ~', 'ask', 'Bash', { command: 'rm -rf ~/' }],
  ['rm -rf dist', 'allow', 'Bash', { command: 'rm -rf dist' }],
  ['railway variables', 'deny', 'Bash', { command: 'railway variables' }],
  ['gh auth token', 'deny', 'Bash', { command: 'gh auth token' }],

  // ---- bash: no spurious prompts for prose
  ['commit msg "truncate"', 'allow', 'Bash', { command: 'git commit -m "truncate long names in budget list"' }],
  ['pr body mentions curl', 'allow', 'Bash', { command: 'gh pr create --body "no curl needed"' }],
  ['commit msg mentions env', 'allow', 'Bash', { command: 'git commit -m "document env handling"' }],

  // ---- bash: everyday dev commands stay unblocked
  ['lint + typecheck', 'allow', 'Bash', { command: 'cd api && bun run lint && bun run typecheck' }],
  ['e2e', 'allow', 'Bash', { command: 'cd api && bun run test:e2e' }],
  ['jest', 'allow', 'Bash', { command: 'cd client && bunx jest --ci' }],
  ['prisma generate', 'allow', 'Bash', { command: 'cd api && bunx prisma generate' }],
  ['git status', 'allow', 'Bash', { command: 'git status && git diff --stat' }],
];

for (const [name, expected, tool, input] of CASES) {
  test(`${expected.padEnd(5)} ${name}`, () => {
    assert.equal(run(tool, input), expected);
  });
}

test('malformed input fails closed', () => {
  const r = spawnSync('node', [HOOK], { input: 'not json', encoding: 'utf8' });
  assert.equal(r.status, 2);
});
