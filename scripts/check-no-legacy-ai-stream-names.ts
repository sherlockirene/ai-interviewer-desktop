// check-no-legacy-ai-stream-names blocks deprecated AI stream naming in source code.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SOURCE_ROOT = path.join(ROOT, 'src');
const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx']);
const SKIP_DIRS = new Set(['node_modules', 'dist', 'coverage', '.git']);

const FORBIDDEN_PATTERNS = [
  /\bstartGenerateAnswerStream\b/g,
  /\bstartGenerateAnswerResultStream\b/g,
  /\bstartAiRequestStream\b/g,
  /\bexecuteAiTaskAsStream\b/g,
];

const collectFiles = (dir: string): string[] => {
  const entries = readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const absolutePath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) {
        continue;
      }
      files.push(...collectFiles(absolutePath));
      continue;
    }
    if (!entry.isFile()) {
      continue;
    }
    if (!SOURCE_EXTENSIONS.has(path.extname(entry.name))) {
      continue;
    }
    files.push(absolutePath);
  }

  return files;
};

const violations: string[] = [];
for (const file of collectFiles(SOURCE_ROOT)) {
  const relativePath = path.relative(ROOT, file);
  const source = readFileSync(file, 'utf-8');
  for (const pattern of FORBIDDEN_PATTERNS) {
    if (!pattern.test(source)) {
      continue;
    }
    violations.push(
      `[legacy-ai-stream-name] ${relativePath} matches ${pattern}`
    );
    break;
  }
}

if (violations.length > 0) {
  console.error('[check-no-legacy-ai-stream-names] Violations found:');
  for (const violation of violations) {
    console.error(`- ${violation}`);
  }
  process.exit(1);
}

console.log('[check-no-legacy-ai-stream-names] OK');
