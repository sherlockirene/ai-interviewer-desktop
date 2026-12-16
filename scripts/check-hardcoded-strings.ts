// check-hardcoded-strings blocks NEW hardcoded user-facing strings in JSX.
// Pre-existing violations are tracked in KNOWN_VIOLATIONS — the script only
// fails when a NEW file introduces hardcoded strings.
//
// Supports both English and Chinese text detection across single and multi-line
// JSX text nodes.
import { type Dirent, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = process.cwd();
const SOURCE_DIR = path.join(ROOT, 'src', 'renderer');
const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx']);
const SKIP_DIRS = new Set([
  'node_modules',
  'dist',
  'coverage',
  '.git',
  'dev',
  '__test__',
  '__tests__',
  '__storybooks__',
  'StorybookExamples',
  // 中文：实验 Story 文案只用于演示；其与正式代码的隔离由 Storybook 边界检查负责。
  'experimentalStories',
]);

// Text patterns that indicate a JSX text node is a hardcoded user-facing string.
// regex captures: leading whitespace (group 1), the actual text (group 2)
const TEXT_NODE_REGEX =
  /(?<![=/])>(\s*)([\u4e00-\u9fff\u3000-\u303f\uff00-\uffefA-Za-z][^<]{1,100})<\//g;

// Patterns that when present on a line disqualify it from being hardcoded.
const ALLOWED_PATTERNS: RegExp[] = [
  // JSX expression (wrapped in {}), likely contains t() or a variable
  /{/,
  // Whitespace-only or empty text
  /^\s*$/,
  // Numeric content
  /^\s*\d+\.?\d*\s*$/,
  // HTML entities
  /^&[a-z]+;$/,
  // aria-* attributes
  /\w+aria\w+=["']/,
  // className/data-*/style attributes
  /(className|data-|style)=["']/,
  // Inside template literal or comment
  /`[^`]*`/,
  // Arrow function expressions (event handlers like `event => handler(event)`)
  /=>/,
  // Event handler call (false positive from regex matching attribute values)
  /on\w+\(/,
];

/**
 * Pre-existing violations — these files have known hardcoded strings.
 * The script allows these but will reject NEW files with hardcoded text.
 */
const KNOWN_VIOLATIONS = new Set<string>([]);

const calcLineCol = (source: string, index: number): [number, number] => {
  const before = source.slice(0, index);
  const line = (before.match(/\n/g)?.length ?? 0) + 1;
  const lastNewline = before.lastIndexOf('\n');
  const col = index - lastNewline;
  return [line, col];
};

export const isHardcodedText = (text: string): boolean => {
  const trimmed = text.trim();
  if (trimmed.length < 2) return false;
  if (ALLOWED_PATTERNS.some(p => p.test(trimmed))) return false;
  // Must contain at least one English word character or Chinese character
  return /[A-Za-z\u4e00-\u9fff]/.test(trimmed);
};

export const collectFiles = (dir: string): string[] => {
  let entries: Dirent[];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }

  const files: string[] = [];
  for (const entry of entries) {
    const absolutePath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      files.push(...collectFiles(absolutePath));
      continue;
    }
    if (!entry.isFile()) continue;
    if (!SOURCE_EXTENSIONS.has(path.extname(entry.name))) continue;
    files.push(absolutePath);
  }
  return files;
};

interface Violation {
  file: string;
  line: number;
  col: number;
  text: string;
}

const REVIEW_COPY_DIRS = [
  path.join(SOURCE_DIR, 'features', 'reviewPlan'),
  path.join(SOURCE_DIR, 'features', 'interview', 'ui', 'reviewInsights'),
];

const findCallEnd = (source: string, openIndex: number): number => {
  let depth = 0;
  let quote: string | undefined;
  let escaped = false;
  for (let index = openIndex; index < source.length; index += 1) {
    const char = source[index];
    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (char === '\\') {
        escaped = true;
      } else if (char === quote) {
        quote = undefined;
      }
      continue;
    }
    if (char === '"' || char === "'" || char === '`') {
      quote = char;
      continue;
    }
    if (char === '(') depth += 1;
    if (char === ')' && --depth === 0) return index + 1;
  }
  return source.length;
};

const findAllowedCallRanges = (source: string): Array<[number, number]> => {
  const ranges: Array<[number, number]> = [];
  const callRegex =
    /(?:createI18nTextProxy|translateI18nText|reviewPlanModelText|formatText)\s*\(/g;
  for (const match of source.matchAll(callRegex)) {
    const openIndex = (match.index ?? 0) + match[0].lastIndexOf('(');
    ranges.push([match.index ?? 0, findCallEnd(source, openIndex)]);
  }
  return ranges;
};

const stripTemplateInterpolations = (value: string): string => {
  let result = '';
  let index = 0;
  while (index < value.length) {
    if (value[index] !== '$' || value[index + 1] !== '{') {
      result += value[index];
      index += 1;
      continue;
    }

    let depth = 1;
    let quote: string | undefined;
    let escaped = false;
    index += 2;
    while (index < value.length && depth > 0) {
      const char = value[index];
      if (quote) {
        if (escaped) escaped = false;
        else if (char === '\\') escaped = true;
        else if (char === quote) quote = undefined;
      } else if (char === '"' || char === "'" || char === '`') {
        quote = char;
      } else if (char === '{') {
        depth += 1;
      } else if (char === '}') {
        depth -= 1;
      }
      index += 1;
    }
  }
  return result;
};

const isInRange = (index: number, ranges: Array<[number, number]>): boolean =>
  ranges.some(([start, end]) => index >= start && index < end);

const stripComments = (source: string): string =>
  source
    .replace(/\/\*[\s\S]*?\*\//g, comment => comment.replace(/[^\n]/g, ' '))
    .replace(/\/\/.*$/gm, comment => comment.replace(/[^\n]/g, ' '));

const looksLikeCopyLiteral = (value: string): boolean =>
  /[\u4e00-\u9fff]/.test(value) || /[A-Za-z]{2,}\s+[A-Za-z]{2,}/.test(value);

const looksLikeUtilityClassList = (value: string): boolean => {
  const tokens = value.trim().split(/\s+/).filter(Boolean);
  const commonUtilityTokens = new Set([
    'absolute',
    'block',
    'border',
    'flex',
    'grid',
    'inline',
    'relative',
    'rounded',
    'shrink-0',
    'space-y-2',
  ]);
  return (
    tokens.length > 0 &&
    tokens.every(
      token => commonUtilityTokens.has(token) || /[-/:()[\]!%]/.test(token)
    )
  );
};

export const findHardcodedExpressionStrings = (
  source: string
): Array<{ index: number; text: string }> => {
  const code = stripComments(source);
  const allowedRanges = findAllowedCallRanges(code);
  const literals: Array<{ index: number; text: string }> = [];
  const literalRegex = /(['"`])((?:\\.|(?!\1)[\s\S])*?)\1/g;
  for (const match of code.matchAll(literalRegex)) {
    const index = match.index ?? 0;
    const value = match[2];
    if (
      !looksLikeCopyLiteral(value) ||
      isInRange(index, allowedRanges) ||
      (match[1] === '`' &&
        /(?:createI18nTextProxy|translateI18nText|reviewPlanModelText|formatText)\s*\(/.test(
          value
        ) &&
        !looksLikeCopyLiteral(stripTemplateInterpolations(value)))
    ) {
      continue;
    }
    const lineStart = code.lastIndexOf('\n', index) + 1;
    const lineEnd = code.indexOf('\n', index);
    const line = code.slice(lineStart, lineEnd === -1 ? code.length : lineEnd);
    if (
      looksLikeUtilityClassList(value) ||
      // 中文：完整的 CSS 混色函数属于展示表达式，不是用户文案；不豁免普通颜色描述。
      /^color-mix\(in (?:srgb|oklab|oklch),[\s\S]+\)$/.test(value.trim()) ||
      /(?:className|data-[\w-]+|style|import\s|from\s|require\s*\(|testId|id\s*:|viewBox|preserveAspectRatio|xmlns|href|\.replace\s*\()/.test(
        line
      )
    ) {
      continue;
    }
    literals.push({ index, text: value });
  }
  return literals;
};

export const main = () => {
  const newViolations: Violation[] = [];
  const knownViolations: Violation[] = [];

  const addViolation = (violation: Violation) => {
    if (KNOWN_VIOLATIONS.has(violation.file)) {
      knownViolations.push(violation);
    } else {
      newViolations.push(violation);
    }
  };

  for (const file of collectFiles(SOURCE_DIR)) {
    const relativePath = path.relative(ROOT, file);
    let source: string;
    try {
      source = readFileSync(file, 'utf-8');
    } catch {
      continue;
    }

    if (source.includes('>') && source.includes('</')) {
      const matches = source.matchAll(TEXT_NODE_REGEX);
      for (const match of matches) {
        const text = match[0];
        const [, leadingWs, content] = match;

        if (!isHardcodedText(text)) continue;

        const [line, col] = calcLineCol(
          source,
          match.index + leadingWs.length + 1
        );
        addViolation({
          file: relativePath,
          line,
          col,
          text: content.trim(),
        });
      }
    }

    const isReviewCopyFile = REVIEW_COPY_DIRS.some(
      dir => file === dir || file.startsWith(`${dir}${path.sep}`)
    );
    if (isReviewCopyFile) {
      for (const literal of findHardcodedExpressionStrings(source)) {
        const [line, col] = calcLineCol(source, literal.index);
        addViolation({
          file: relativePath,
          line,
          col,
          text: literal.text,
        });
      }
    }
  }

  // Report known violations as info (not a failure)
  if (knownViolations.length > 0) {
    const knownCounts = new Map<string, number>();
    for (const violation of knownViolations) {
      knownCounts.set(
        violation.file,
        (knownCounts.get(violation.file) ?? 0) + 1
      );
    }
    console.log(
      `[check-hardcoded-strings] Known violations: ${knownViolations.length} strings in ${knownCounts.size} pre-existing files (not blocking):`
    );
    for (const [file, count] of knownCounts) {
      console.log(`  ${file} (${count})`);
    }
    console.log('');
  }

  // Report new violations as errors (blocking)
  if (newViolations.length > 0) {
    console.error(
      '[check-hardcoded-strings] NEW hardcoded user-facing strings found:'
    );
    console.error('  These should use the i18n t() function instead.\n');
    for (const v of newViolations) {
      console.error(`  ${v.file}:${v.line}:${v.col} — "${v.text}"`);
    }
    console.error('\n  If this is a false positive, add an exception in');
    console.error('  scripts/check-hardcoded-strings.ts (KNOWN_VIOLATIONS).\n');
    process.exit(1);
  }

  console.log(
    '[check-hardcoded-strings] OK — no new hardcoded strings detected'
  );
};

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main();
}
