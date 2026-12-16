// check-i18n-keys verifies that all t() keys used in source code exist in locale JSON files.
import { type Dirent, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ROOT = process.cwd();
const SOURCE_DIR = path.join(ROOT, 'src', 'renderer');
const LOCALE_DIR = path.join(ROOT, 'src', 'locales');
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
]);
const SUPPORTED_LOCALES = ['en', 'zh-CN'];

interface MissingKey {
  file: string;
  key: string;
  namespace: string;
  locale: string;
}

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
    } else if (
      entry.isFile() &&
      SOURCE_EXTENSIONS.has(path.extname(entry.name))
    ) {
      files.push(absolutePath);
    }
  }
  return files;
};

export const loadLocales = (): Record<
  string,
  Record<string, Record<string, unknown>>
> => {
  const locales: Record<string, Record<string, Record<string, unknown>>> = {};
  const langDirs = readdirSync(LOCALE_DIR, { withFileTypes: true })
    .filter(e => e.isDirectory())
    .map(e => e.name);
  for (const lang of langDirs) {
    locales[lang] = {};
    for (const file of readdirSync(path.join(LOCALE_DIR, lang)).filter(f =>
      f.endsWith('.json')
    )) {
      const ns = path.basename(file, '.json');
      locales[lang][ns] = JSON.parse(
        readFileSync(path.join(LOCALE_DIR, lang, file), 'utf-8')
      );
    }
  }
  return locales;
};

export const keyExists = (
  obj: Record<string, unknown>,
  keyPath: string
): boolean => {
  const parts = keyPath.split('.');
  let current: unknown = obj;
  for (const part of parts) {
    if (current == null || typeof current !== 'object') return false;
    current = (current as Record<string, unknown>)[part];
  }
  return current !== undefined;
};

/**
 * 从 createI18nTextProxy 的兜底对象中提取所有字符串叶子，确保嵌套文案也参与资源校验。
 * 兜底对象经常先声明为同文件常量，因此同时解析该文件顶层的 const 引用。
 */
const addProxyFallbackKeys = (
  source: string,
  addKey: (namespace: string, key: string) => void
): void => {
  const sourceFile = ts.createSourceFile(
    'i18n-source.tsx',
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX
  );
  const initializers = new Map<string, ts.Expression>();

  const unwrap = (expression: ts.Expression): ts.Expression => {
    if (
      ts.isParenthesizedExpression(expression) ||
      ts.isAsExpression(expression) ||
      ts.isTypeAssertionExpression(expression) ||
      ts.isNonNullExpression(expression) ||
      ts.isSatisfiesExpression(expression)
    ) {
      return unwrap(expression.expression);
    }
    return expression;
  };

  for (const statement of sourceFile.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    for (const declaration of statement.declarationList.declarations) {
      if (ts.isIdentifier(declaration.name) && declaration.initializer) {
        initializers.set(declaration.name.text, declaration.initializer);
      }
    }
  }

  const readString = (expression: ts.Expression | undefined): string | null => {
    if (!expression) return null;
    const value = unwrap(expression);
    return ts.isStringLiteral(value) ||
      ts.isNoSubstitutionTemplateLiteral(value)
      ? value.text
      : null;
  };

  const collectLeaves = (
    expression: ts.Expression,
    namespace: string,
    prefix: string,
    resolving: Set<string>
  ): void => {
    const value = unwrap(expression);
    if (ts.isIdentifier(value)) {
      if (resolving.has(value.text)) return;
      const initializer = initializers.get(value.text);
      if (!initializer) return;
      const nextResolving = new Set(resolving);
      nextResolving.add(value.text);
      collectLeaves(initializer, namespace, prefix, nextResolving);
      return;
    }

    if (ts.isObjectLiteralExpression(value)) {
      for (const property of value.properties) {
        if (!ts.isPropertyAssignment(property)) continue;
        const name = property.name;
        const propertyName =
          ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : null;
        if (propertyName === null) continue;
        collectLeaves(
          property.initializer,
          namespace,
          `${prefix}.${propertyName}`,
          resolving
        );
      }
      return;
    }

    if (ts.isArrayLiteralExpression(value)) {
      value.elements.forEach((element, index) => {
        if (ts.isExpression(element)) {
          collectLeaves(element, namespace, `${prefix}.${index}`, resolving);
        }
      });
      return;
    }

    if (readString(value) !== null) addKey(namespace, prefix);
  };

  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === 'createI18nTextProxy'
    ) {
      const namespace = readString(node.arguments[0]);
      const prefix = readString(node.arguments[1]);
      if (namespace !== null && prefix !== null) {
        addKey(namespace, prefix);
        const fallback = node.arguments[2];
        if (fallback) collectLeaves(fallback, namespace, prefix, new Set());
      }
    }
    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
};

export const extractKeys = (source: string): Map<string, Set<string>> => {
  const result = new Map<string, Set<string>>();
  const addKey = (ns: string, key: string) => {
    if (result.has(ns)) {
      result.get(ns)?.add(key);
    } else {
      const keys = new Set<string>();
      keys.add(key);
      result.set(ns, keys);
    }
  };

  // Find all useTranslation() calls with their positions
  const nsByPosition: Array<{ pos: number; ns: string }> = [];
  const transRegex = /useTranslation\(['"`]([\w-]+)['"`]\)/g;
  for (const match of source.matchAll(transRegex)) {
    nsByPosition.push({ pos: match.index, ns: match[1] });
  }

  const DEFAULT_NS = 'common';

  // All t() calls: { position, key, explicitNs? }
  const calls: Array<{ pos: number; key: string; explicitNs?: string }> = [];

  // Pattern 1: t('key', { ns: 'ns' }) with explicit namespace
  const tWithNsRegex =
    /[.\w]?\bt\(['"`]([\w.-]+)['"`][\s\S]{0,200}?ns:\s*['"`]([\w-]+)['"`]/g;
  for (const match of source.matchAll(tWithNsRegex)) {
    // Skip if preceded by a dot or word char (e.g., i18next.t(...))
    if (match.index > 0 && /[.\w]/.test(source[match.index - 1])) continue;
    calls.push({ pos: match.index, key: match[1], explicitNs: match[2] });
  }

  // Pattern 2: t('key') with implicit namespace
  const tSimpleRegex = /(?<![.\w])t\(['"`]([\w.-]+)['"`]/g;
  for (const match of source.matchAll(tSimpleRegex)) {
    const alreadyMatched = calls.some(c => c.pos === match.index);
    if (!alreadyMatched) {
      calls.push({ pos: match.index, key: match[1] });
    }
  }

  // Pattern 3: i18n.t('key', { ns: 'ns' })
  const i18nWithNsRegex =
    /i18n\.t\(['"`]([\w.-]+)['"`][\s\S]{0,200}?ns:\s*['"`]([\w-]+)['"`]/g;
  for (const match of source.matchAll(i18nWithNsRegex)) {
    calls.push({ pos: match.index, key: match[1], explicitNs: match[2] });
  }

  // Pattern 4: translateI18nText('namespace', 'key', ...)
  const translateTextRegex =
    /translateI18nText\(\s*['"`]([\w-]+)['"`]\s*,\s*['"`]([\w.-]+)['"`]/g;
  for (const match of source.matchAll(translateTextRegex)) {
    addKey(match[1], match[2]);
  }

  // Pattern 5: createI18nTextProxy namespace + every fallback leaf.
  addProxyFallbackKeys(source, addKey);

  // Pattern 6: reviewPlanModelText('key', ...)
  const modelTextRegex = /reviewPlanModelText\(\s*['"`]([\w.-]+)['"`]/g;
  for (const match of source.matchAll(modelTextRegex)) {
    addKey('reviewPlan', `model.${match[1]}`);
  }

  // Resolve namespace for each call
  for (const call of calls) {
    if (call.explicitNs) {
      addKey(call.explicitNs, call.key);
    } else {
      // Find the nearest useTranslation() before this call
      let ns = DEFAULT_NS;
      for (const entry of nsByPosition) {
        if (entry.pos < call.pos) {
          ns = entry.ns;
        }
      }
      addKey(ns, call.key);
    }
  }

  return result;
};

export const main = () => {
  const locales = loadLocales();
  const allMissing: MissingKey[] = [];

  for (const file of collectFiles(SOURCE_DIR)) {
    let source: string;
    try {
      source = readFileSync(file, 'utf-8');
    } catch {
      continue;
    }

    if (
      !source.includes('t(') &&
      !source.includes('translateI18nText(') &&
      !source.includes('createI18nTextProxy(') &&
      !source.includes('reviewPlanModelText(')
    ) {
      continue;
    }

    const relativePath = path.relative(ROOT, file);
    const sourceKeys = extractKeys(source);

    for (const [ns, keys] of sourceKeys) {
      for (const key of keys) {
        for (const locale of SUPPORTED_LOCALES) {
          const nsData = locales[locale]?.[ns];
          if (!nsData || !keyExists(nsData, key)) {
            allMissing.push({ file: relativePath, key, namespace: ns, locale });
          }
        }
      }
    }
  }

  if (allMissing.length > 0) {
    console.error('\n[check-i18n-keys] Missing i18n keys in locale files:\n');
    // Deduplicate and group: namespace:key -> [locales]
    const groups = new Map<string, Set<string>>();
    for (const mk of allMissing) {
      const g = `${mk.namespace}:${mk.key}`;
      if (groups.has(g)) {
        groups.get(g)?.add(mk.locale);
      } else {
        groups.set(g, new Set([mk.locale]));
      }
    }
    for (const [key, locales] of groups) {
      console.error(`  ${key} (missing in: ${[...locales].join(', ')})`);
    }
    console.error('\n[HINT] Add them to src/locales/{lang}/{namespace}.json\n');
    process.exit(1);
  }

  console.log('[check-i18n-keys] OK — all i18n keys found in locale files');
};

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main();
}
