// check-no-legacy-display-paths blocks reintroducing deprecated display components.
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

const LEGACY_PATTERNS = [
  /\/MarkdownContent(?:'|")/g,
  /from\s+['"]\.\/MarkdownContent['"]/g,
  /from\s+['"]\.\.\/MarkdownContent['"]/g,
  /features\/interview\/ui\/answerArea\/MarkdownContent/g,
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
  for (const pattern of LEGACY_PATTERNS) {
    if (pattern.test(source)) {
      violations.push(
        `[legacy-display-path] ${relativePath} matches ${pattern}`
      );
      break;
    }
  }
}

if (violations.length > 0) {
  console.error('[check-no-legacy-display-paths] Violations found:');
  for (const violation of violations) {
    console.error(`- ${violation}`);
  }
  process.exit(1);
}

console.log('[check-no-legacy-display-paths] OK');
