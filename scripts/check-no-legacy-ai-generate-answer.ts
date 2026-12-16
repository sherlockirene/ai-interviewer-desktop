// check-no-legacy-ai-generate-answer blocks new direct App AI legacy calls.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SOURCE_ROOT = path.join(ROOT, 'src');
const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx']);
const SKIP_DIRS = new Set([
  'node_modules',
  'dist',
  'coverage',
  '.git',
  '__test__',
  '__tests__',
  '__storybooks__',
]);

const ALLOWED_CALLER_FILES = new Set([
  'src/renderer/facade/preload/aiFacade.ts',
]);

const LEGACY_CALL_PATTERNS = [
  /\baiApi\??\.generateAnswer\s*\(/g,
  /window\.App(?:\?\.)?\.ai(?:\?\.)?\.generateAnswer\s*\(/g,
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
    const extension = path.extname(entry.name);
    if (!SOURCE_EXTENSIONS.has(extension)) {
      continue;
    }
    files.push(absolutePath);
  }
  return files;
};

const violations: string[] = [];
const files = collectFiles(SOURCE_ROOT);
for (const file of files) {
  const relativePath = path.relative(ROOT, file);
  if (ALLOWED_CALLER_FILES.has(relativePath)) {
    continue;
  }
  let source = '';
  try {
    source = readFileSync(file, 'utf-8');
  } catch (error) {
    const nodeError = error as NodeJS.ErrnoException;
    if (nodeError.code === 'ENOENT') {
      continue;
    }
    throw error;
  }
  for (const pattern of LEGACY_CALL_PATTERNS) {
    if (pattern.test(source)) {
      violations.push(
        `[legacy-ai-generateAnswer-call] ${relativePath} matches ${pattern}`
      );
      break;
    }
  }
}

if (violations.length > 0) {
  console.error('[check-no-legacy-ai-generate-answer] Violations found:');
  for (const violation of violations) {
    console.error(`- ${violation}`);
  }
  process.exit(1);
}

console.log('[check-no-legacy-ai-generate-answer] OK');
