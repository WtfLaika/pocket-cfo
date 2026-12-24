// Run by the root pre-commit hook (see ../.husky/pre-commit).
// Commands run from this directory against the staged files that live here.
export default {
  "*.{ts,tsx}": [
    "eslint --fix",
    // tsc can't check single files (it needs tsconfig), so check the whole project.
    () => "tsc --noEmit",
  ],
  "*.{js,jsx}": "eslint --fix",
};
