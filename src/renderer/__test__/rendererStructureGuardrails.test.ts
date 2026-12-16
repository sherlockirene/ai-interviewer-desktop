/*
 * Renderer structure guardrail tests for strict renderer layout.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const RENDERER_ROOT = path.resolve(process.cwd(), 'src/renderer');
const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx']);
const SKIP_DIR_NAMES = new Set([
  'node_modules',
  'dist',
  'coverage',
  '__test__',
  '__storybooks__',
]);

const FORBIDDEN_TOP_LEVEL_DIRS = ['screens', 'components', 'services', 'lib'];
const SHARED_UI_FEATURES_DIR = ['shared', 'ui', 'features'].join('/');
const SHARED_UI_SETTINGS_PAGE_SEGMENT = [
  'features',
  'settings',
  'SettingsPage',
].join('/');
const FORBIDDEN_NESTED_DIRS = [
  'features/legacy',
  `shared/${'ui_legacy'}`,
  SHARED_UI_FEATURES_DIR,
];
const FORBIDDEN_SHARED_UI_DOMAIN_DIRS = [
  'AnswerArea',
  'QuestionArea',
  'InterviewOverlay',
  'PendingQuestionPanel',
  'QuickControls',
  'InterviewReplay',
  'AuthSessionPanel',
];
const SHARED_UI_ALLOWED_DIRS = new Set([
  // 中文：文档导入三入口复用的中立选择器/状态控件，已在批准方案中归入公共UI。
  'documents',
  'ImageLightbox',
  'Modal',
  'HeaderBar',
  'StatusBar',
  'NotificationHost',
  'UIControlPanel',
  'StorybookExamples',
  'BehaviorToggles',
  'AboutDiagnosticsPage',
  'ErrorBoundary',
  'WindowsTitleBar',
  'display',
  'primitives',
  'shared',
  '__test__',
  'LoadingIndicator',
  // 中文：主题是共享 UI 配色底座，不是业务状态或服务模块。
  'theme',
]);

const TOP_LEVEL_WHITELIST = new Set([
  'app',
  'pages',
  'features',
  'shared',
  'application',
  'facade',
  'store',
  'stores',
  'i18n',
  'dev',
  '__test__',
  'domain',
  'hooks',
  'infrastructure',
  'videoStories',
  'experimentalStories',
]);
const FEATURE_ROOT_SEGMENT = 'renderer/features';
const PAGE_ROOT_SEGMENT = 'renderer/pages';
const SHARED_UI_ROOT_SEGMENT = 'renderer/shared/ui';
const AUTH_PANEL_INTERNAL_ROOT_SEGMENT =
  'renderer/features/auth/ui/AuthSessionPanel';
const FEATURE_INTERNAL_IMPORT_REGEX =
  /^renderer\/features\/[^/]+\/(?:ui|hooks|model|utils)(?:\/|$)/;

const FORBIDDEN_IMPORT_SEGMENTS = [
  'screens',
  'components',
  'services',
  'lib',
  'legacy',
  'ui_legacy',
];
const SHARED_UI_SEGMENT = 'shared/ui';
const SEALED_SHARED_UI_IMPORT_SEGMENTS = [
  SHARED_UI_SETTINGS_PAGE_SEGMENT,
  'AnswerArea',
  'QuestionArea',
  'InterviewOverlay',
  'PendingQuestionPanel',
  'QuickControls',
  'InterviewReplay',
  'AuthSessionPanel',
];

const FORBIDDEN_IMPORT_PATTERNS = [
  ...FORBIDDEN_IMPORT_SEGMENTS.map(segment => `/${segment}/`),
  ...FORBIDDEN_IMPORT_SEGMENTS.map(segment => `renderer/${segment}`),
  ...FORBIDDEN_IMPORT_SEGMENTS.map(
    segment => `src/renderer/${segment}`
  ),
  'renderer/features/legacy',
  `renderer/shared/${'ui_legacy'}`,
  ...SEALED_SHARED_UI_IMPORT_SEGMENTS.map(
    segment => `renderer/${SHARED_UI_SEGMENT}/${segment}`
  ),
  'src/renderer/features/legacy',
  `src/renderer/shared/${'ui_legacy'}`,
  ...SEALED_SHARED_UI_IMPORT_SEGMENTS.map(
    segment => `src/renderer/${SHARED_UI_SEGMENT}/${segment}`
  ),
  `/${SHARED_UI_SETTINGS_PAGE_SEGMENT}`,
];
const FORBIDDEN_FEATURE_MAIN_IMPORT_REGEX =
  /^(renderer|src\/renderer)\/features\/[^/]+\/main(?:\/|$)/;
const FEATURE_UI_COMPONENT_FILE_ALLOWLIST = new Set([
  'mainReplaySidebar.tsx',
]);

const collectSourceFiles = (dirPath: string): string[] => {
  const entries = readdirSync(dirPath, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const absolutePath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIR_NAMES.has(entry.name)) {
        continue;
      }
      files.push(...collectSourceFiles(absolutePath));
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

const readImports = (source: string): string[] => {
  const imports: string[] = [];
  const importRegex =
    /(?:import\s+[^'\"]*from\s+['\"]([^'\"]+)['\"]|import\(['\"]([^'\"]+)['\"]\))/g;
  let match: RegExpExecArray | null;
  for (
    match = importRegex.exec(source);
    match !== null;
    match = importRegex.exec(source)
  ) {
    const specifier = match[1] ?? match[2];
    if (specifier) {
      imports.push(specifier);
    }
  }
  return imports;
};

const readSourceSafely = (filePath: string): string | null => {
  try {
    return readFileSync(filePath, 'utf-8');
  } catch (error) {
    const nodeError = error as NodeJS.ErrnoException;
    if (nodeError.code === 'ENOENT') {
      return null;
    }
    throw error;
  }
};

const scanImportViolations = (): string[] => {
  const files = collectSourceFiles(RENDERER_ROOT);
  const violations: string[] = [];
  for (const file of files) {
    const source = readSourceSafely(file);
    if (source === null) {
      continue;
    }
    const imports = readImports(source);
    for (const specifier of imports) {
      if (FORBIDDEN_FEATURE_MAIN_IMPORT_REGEX.test(specifier)) {
        const relativePath = path.relative(RENDERER_ROOT, file);
        violations.push(`${relativePath} -> ${specifier}`);
        continue;
      }
      if (!FORBIDDEN_IMPORT_PATTERNS.some(pattern => specifier.includes(pattern))) {
        continue;
      }
      const relativePath = path.relative(RENDERER_ROOT, file);
      violations.push(`${relativePath} -> ${specifier}`);
    }
  }
  return violations;
};

const resolveRendererImportPath = (
  sourceFilePath: string,
  specifier: string
): string | null => {
  if (specifier.startsWith('renderer/')) {
    return specifier;
  }
  if (specifier.startsWith('src/renderer/')) {
    return specifier.replace('src/', '');
  }
  if (!specifier.startsWith('.')) {
    return null;
  }
  const absolutePath = path.resolve(path.dirname(sourceFilePath), specifier);
  const relativeToRenderer = path.relative(RENDERER_ROOT, absolutePath);
  if (relativeToRenderer.startsWith('..')) {
    return null;
  }
  const normalized = relativeToRenderer.split(path.sep).join('/');
  return `renderer/${normalized}`;
};

const collectPrefixViolations = (
  includePrefix: string,
  forbiddenPrefixes: string[]
): string[] => {
  const files = collectSourceFiles(path.join(RENDERER_ROOT, includePrefix));
  const violations: string[] = [];
  for (const file of files) {
    const source = readSourceSafely(file);
    if (source === null) {
      continue;
    }
    const imports = readImports(source);
    for (const specifier of imports) {
      const resolved = resolveRendererImportPath(file, specifier);
      if (!resolved) {
        continue;
      }
      if (
        !forbiddenPrefixes.some(
          prefix => resolved === prefix || resolved.startsWith(`${prefix}/`)
        )
      ) {
        continue;
      }
      const relativePath = path.relative(RENDERER_ROOT, file);
      violations.push(`${relativePath} -> ${specifier} => ${resolved}`);
    }
  }
  return violations;
};

const resolvePageImportPath = (
  pageFilePath: string,
  specifier: string
): string | null => {
  return resolveRendererImportPath(pageFilePath, specifier);
};

const collectFeatureMainDirViolations = (): string[] => {
  const featuresRoot = path.join(RENDERER_ROOT, 'features');
  if (!existsSync(featuresRoot)) {
    return [];
  }
  const domains = readdirSync(featuresRoot, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name);

  const violations: string[] = [];
  for (const domain of domains) {
    const mainDir = path.join(featuresRoot, domain, 'main');
    if (!existsSync(mainDir)) {
      continue;
    }
    violations.push(`features/${domain}/main`);
  }
  return violations;
};

const collectFeatureNamingViolations = (): string[] => {
  const files = collectSourceFiles(path.join(RENDERER_ROOT, 'features'));
  const violations: string[] = [];
  for (const file of files) {
    const normalized = file.split(path.sep).join('/');
    const relativePath = path.relative(RENDERER_ROOT, file);
    const baseName = path.basename(file);
    const ext = path.extname(file);
    const isTestOrStorybook =
      normalized.includes('/__test__/') ||
      normalized.includes('/__storybooks__/');
    if (isTestOrStorybook) {
      continue;
    }

    if (
      normalized.includes('/container/') &&
      ext === '.tsx' &&
      !baseName.endsWith('.container.tsx')
    ) {
      violations.push(
        `${relativePath} should use *.container.tsx inside container/`
      );
    }

    if (
      normalized.includes('/types/') &&
      ext === '.ts' &&
      baseName !== 'index.ts' &&
      !baseName.endsWith('.types.ts')
    ) {
      violations.push(`${relativePath} should use *.types.ts inside types/`);
    }

    if (normalized.includes('/hooks/') && ext === '.ts' && baseName.startsWith('use')) {
      if (!/^use[A-Z][A-Za-z0-9]*(?:\.[a-z0-9-]+)?\.ts$/.test(baseName)) {
        violations.push(
          `${relativePath} should use useX.ts naming for hook files`
        );
      }
    }

    if (normalized.includes('/ui/') && ext === '.tsx') {
      if (FEATURE_UI_COMPONENT_FILE_ALLOWLIST.has(baseName)) {
        continue;
      }
      const isPascalComponent = /^[A-Z][A-Za-z0-9]*\.tsx$/.test(baseName);
      const isViewOrContainer =
        /^[A-Z][A-Za-z0-9]*\.(view|container)\.tsx$/.test(baseName);
      if (!isPascalComponent && !isViewOrContainer) {
        violations.push(`${relativePath} should use PascalCase.tsx under ui/`);
      }
    }

    if (ext === '.tsx' && baseName.includes('.view.')) {
      if (!/^[A-Z][A-Za-z0-9]*\.view\.tsx$/.test(baseName)) {
        violations.push(`${relativePath} should use *.view.tsx naming`);
      }
    }
  }
  return violations;
};

const collectFeatureApiBoundaryViolations = (
  includePrefixes: string[]
): string[] => {
  const violations: string[] = [];
  for (const includePrefix of includePrefixes) {
    const root = path.join(RENDERER_ROOT, includePrefix);
    if (!existsSync(root)) {
      continue;
    }
    const files = collectSourceFiles(root);
    for (const file of files) {
      const source = readSourceSafely(file);
      if (source === null) {
        continue;
      }
      const imports = readImports(source);
      for (const specifier of imports) {
        const resolved = resolveRendererImportPath(file, specifier);
        if (!resolved) {
          continue;
        }
        if (!FEATURE_INTERNAL_IMPORT_REGEX.test(resolved)) {
          continue;
        }
        const relativePath = path.relative(RENDERER_ROOT, file);
        violations.push(`${relativePath} -> ${specifier} => ${resolved}`);
      }
    }
  }
  return violations;
};

const collectExamplesImportViolations = (): string[] => {
  const files = collectSourceFiles(RENDERER_ROOT);
  const violations: string[] = [];
  for (const file of files) {
    const source = readSourceSafely(file);
    if (source === null) {
      continue;
    }
    const imports = readImports(source);
    for (const specifier of imports) {
      if (!specifier.includes('__examples__')) {
        continue;
      }
      const relativePath = path.relative(RENDERER_ROOT, file);
      violations.push(`${relativePath} -> ${specifier}`);
    }
  }
  return violations;
};

describe('renderer structure guardrails', () => {
  it('disallows forbidden top-level renderer directories', () => {
    const existing = FORBIDDEN_TOP_LEVEL_DIRS.filter(name =>
      existsSync(path.join(RENDERER_ROOT, name))
    );
    expect(existing).toEqual([]);
  });

  it('disallows forbidden nested renderer directories', () => {
    const existing = FORBIDDEN_NESTED_DIRS.filter(name =>
      existsSync(path.join(RENDERER_ROOT, name))
    );
    expect(existing).toEqual([]);
  });

  it('disallows main buckets directly under features domains', () => {
    const violations = collectFeatureMainDirViolations();
    expect(violations).toEqual([]);
  });

  it('disallows sealed domain ui directories under shared/ui', () => {
    const sharedUiRoot = path.join(RENDERER_ROOT, 'shared', 'ui');
    const violations = FORBIDDEN_SHARED_UI_DOMAIN_DIRS.filter(name =>
      existsSync(path.join(sharedUiRoot, name))
    );
    expect(violations).toEqual([]);
  });

  it('keeps shared/ui directories inside allowed set', () => {
    const sharedUiRoot = path.join(RENDERER_ROOT, 'shared', 'ui');
    const entries = readdirSync(sharedUiRoot, { withFileTypes: true });
    const extra = entries
      .filter(entry => entry.isDirectory())
      .map(entry => entry.name)
      .filter(name => !SHARED_UI_ALLOWED_DIRS.has(name));
    expect(extra).toEqual([]);
  });

  it('keeps renderer top-level directories inside whitelist', () => {
    const entries = readdirSync(RENDERER_ROOT, { withFileTypes: true });
    const extraDirs = entries
      .filter(entry => entry.isDirectory())
      .map(entry => entry.name)
      .filter(name => !TOP_LEVEL_WHITELIST.has(name));
    expect(extraDirs).toEqual([]);
  });

  it('disallows forbidden import path segments', () => {
    const violations = scanImportViolations();
    expect(violations).toEqual([]);
  });

  it('prevents shared from importing features', () => {
    const violations = collectPrefixViolations('shared', [FEATURE_ROOT_SEGMENT]);
    expect(violations).toEqual([]);
  });

  it('prevents features from importing pages', () => {
    const violations = collectPrefixViolations('features', [PAGE_ROOT_SEGMENT]);
    expect(violations).toEqual([]);
  });

  it('prevents application from importing features or shared/ui', () => {
    const violations = collectPrefixViolations('application', [
      FEATURE_ROOT_SEGMENT,
      SHARED_UI_ROOT_SEGMENT,
    ]);
    expect(violations).toEqual([]);
  });

  it('prevents settings from deep importing auth panel internals', () => {
    const violations = collectPrefixViolations('features/settings', [
      AUTH_PANEL_INTERNAL_ROOT_SEGMENT,
    ]);
    expect(violations).toEqual([]);
  });

  it('limits pages imports to app/features/shared', () => {
    const files = collectSourceFiles(path.join(RENDERER_ROOT, 'pages'));
    const violations: string[] = [];
    for (const file of files) {
      const source = readSourceSafely(file);
      if (source === null) {
        continue;
      }
      const imports = readImports(source);
      for (const specifier of imports) {
        const resolved = resolvePageImportPath(file, specifier);
        if (!resolved) {
          continue;
        }
        if (
          resolved.startsWith('renderer/app') ||
          resolved.startsWith('renderer/features') ||
          resolved.startsWith('renderer/shared')
        ) {
          continue;
        }
        const relativePath = path.relative(RENDERER_ROOT, file);
        violations.push(`${relativePath} -> ${specifier} => ${resolved}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('enforces lightweight feature naming conventions', () => {
    const violations = collectFeatureNamingViolations();
    expect(violations).toEqual([]);
  });

  it('limits app/pages/application/shared feature imports to public api', () => {
    const violations = collectFeatureApiBoundaryViolations([
      'app',
      'pages',
      'application',
      'shared',
    ]);
    expect(violations).toEqual([]);
  });

  it('prevents production imports from settings sections __examples__', () => {
    const violations = collectExamplesImportViolations();
    expect(violations).toEqual([]);
  });
});
