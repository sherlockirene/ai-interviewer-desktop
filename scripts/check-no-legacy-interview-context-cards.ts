// check-no-legacy-interview-context-cards blocks new imports of transitional context cards/views.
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

const ALLOWED_FILES = new Set<string>();

const LEGACY_IMPORT_PATTERNS = [
  /from\s+['"][^'"]*\/StructuredResumeView['"]/g,
  /from\s+['"][^'"]*\/StructuredJobView['"]/g,
  /from\s+['"]\.\/StructuredResumeView['"]/g,
  /from\s+['"]\.\/StructuredJobView['"]/g,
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
  if (ALLOWED_FILES.has(relativePath)) {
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
  for (const pattern of LEGACY_IMPORT_PATTERNS) {
    if (pattern.test(source)) {
      violations.push(
        `[legacy-interview-context-cards] ${relativePath} matches ${pattern}`
      );
      break;
    }
  }
}

if (violations.length > 0) {
  console.error(
    '[check-no-legacy-interview-context-cards] Violations found:'
  );
  for (const violation of violations) {
    console.error(`- ${violation}`);
  }
  process.exit(1);
}

console.log('[check-no-legacy-interview-context-cards] OK');
