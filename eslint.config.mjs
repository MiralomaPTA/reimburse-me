import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // pdf.js, copied from node_modules by scripts/copy-pdfjs.mjs:
    "public/pdfjs/**",
    // Local Claude Code worktrees, each a full copy of the repo (gitignored):
    ".claude/worktrees/**",
  ]),
]);

export default eslintConfig;
