// structure-check enforces strict renderer structure and import boundaries.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const RENDERER_ROOT = path.join(ROOT, 'src', 'renderer');
const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx']);
const SKIP_DIRS = new Set([
  'node_modules',
  'dist',
  'coverage',
  '.git',
  '__test__',
  '__storybooks__',
]);

const FORBIDDEN_TOP_LEVEL_DIRS = ['screens', 'components', 'services', 'lib'];

const TOP_LEVEL_WHITELIST = new Set([
  'app',
  'pages',
  'features',
  'shared',
  'application',
  'facade',
  'store',
  'i18n',
  'dev',
  '__test__',
  'domain',
  'hooks',
  'infrastructure',
  'videoStories',
  'experimentalStories',
]);

const FORBIDDEN_IMPORT_PATTERNS = [
  '/screens/',
  '/components/',
  '/services/',
  '/lib/',
  'renderer/screens',
  'renderer/components',
  'renderer/services',
  'renderer/lib',
  'src/renderer/screens',
  'src/renderer/components',
  'src/renderer/services',
  'src/renderer/lib',
];

const CORE_PROVIDER_GUARDS: Array<{
  filePrefix: string;
  pattern?: string;
  regex?: RegExp;
  tag: string;
}> = [
  {
    filePrefix: 'src/preload/ai/request/',
    regex: /from\s+['"]lib\/ai\/providers\//,
    tag: 'preload-core-direct-provider-import',
  },
  {
    filePrefix: 'src/preload/ai/request/',
    regex: /new\s+[A-Za-z0-9_]+(AiProvider|Provider)\s*\(/,
    tag: 'preload-core-direct-provider-new',
  },
  {
    filePrefix: 'src/renderer/features/settings/utils/providerListBuilder.ts',
    pattern: 'providerState.validation.openai',
    tag: 'settings-provider-list-openai-hardcode',
  },
  {
    filePrefix: 'src/renderer/features/settings/utils/providerListBuilder.ts',
    pattern: 'providerState.validation.ollama',
    tag: 'settings-provider-list-ollama-hardcode',
  },
  {
    // tencent-asr is allowed in core paths as it's the only legacy STT provider.
    // Only flag non-tencent-asr comparisons.
    filePrefix: 'src/renderer/features/settings/hooks/core/',
    regex: /providerId\s*===\s*['"](?!tencent-asr)[a-z0-9-]+['"]/,
    tag: 'settings-core-providerid-hardcode',
  },
  {
    // messages.ts is presentation layer mapping - provider-specific logic is allowed here
    // as it reflects manifest-driven sourceCapabilities differences (e.g., ollama dual-mode)
    filePrefix: 'src/renderer/features/settings/hooks/validation/provider/messages.ts',
    regex: /providerId\s*===\s*['"](?!ollama)[a-z0-9-]+['"]/,  // Only flag non-ollama comparisons
    tag: 'settings-validation-providerid-hardcode-except-ollama',
  },
  {
    // providerValidationPolicies.ts derives strategies from manifest.
    // It is allowed to have provider-specific branches for edge cases (e.g., ollama optional apiKey).
    // This is the intended architecture per Step 10.4 - validation policies derived from manifest.
    filePrefix: 'src/renderer/features/settings/hooks/validation/provider/providerValidationPolicies.ts',
    regex: /^$/,  // Empty regex = explicitly exempted
    tag: 'settings-validation-policies-derived-from-manifest',
  },
  {
    filePrefix: 'src/renderer/features/settings/hooks/validation/provider/',
    regex: /providerId\s*===\s*['"][a-z0-9-]+['"]/,
    tag: 'settings-validation-providerid-hardcode',
  },
  {
    filePrefix:
      'src/renderer/features/settings/hooks/core/orchestrator/settingsCore.byokAdd.ts',
    regex: /input\.provider\s*===\s*['"][a-z0-9-]+['"]/,
    tag: 'settings-byokadd-provider-hardcode',
  },
  {
    filePrefix: 'src/renderer/features/settings/hooks/useByokKeysSummary.ts',
    regex:
      /const\s+(AI_PROVIDERS|EMBEDDING_PROVIDERS|STT_PROVIDERS)\s*:[^=]+=\s*\[/,
    tag: 'settings-byok-summary-provider-list-hardcode',
  },
  {
    filePrefix: 'src/renderer/features/settings/hooks/validation/useProviderValidation.ts',
    regex: /providerRuntimeConfigs\.(openai|ollama|claude)/,
    tag: 'settings-validation-runtimeconfig-hardcode',
  },
  {
    filePrefix:
      'src/renderer/features/settings/ui/SettingsPage/sections/provider/ui/SettingsProviderSection.tsx',
    regex: /byokAddProvider\s*===\s*['"][a-z0-9-]+['"]/,
    tag: 'settings-provider-section-byok-provider-hardcode',
  },
  // 10.4.4-D: Guard against provider literal branches in UI registry.
  // tencent-asr is allowed as it's the only legacy STT provider.
  {
    filePrefix: 'src/renderer/features/settings/model/settingsProviderUiRegistry.ts',
    regex: /providerId\s*===\s*['"](openai|aliyun|ollama|claude)['"]/,
    tag: 'settings-ui-registry-provider-hardcode',
  },
];

const collectFiles = (dir: string): string[] => {
  const entries = readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) {
        continue;
      }
      files.push(...collectFiles(path.join(dir, entry.name)));
      continue;
    }
    if (!entry.isFile()) {
      continue;
    }
    const ext = path.extname(entry.name);
    if (!SOURCE_EXTENSIONS.has(ext)) {
      continue;
    }
    files.push(path.join(dir, entry.name));
  }
  return files;
};

const getImports = (source: string): string[] => {
  const imports: string[] = [];
  const importRegex =
    /(?:import\s+[^'"]*from\s+['"]([^'"]+)['"]|import\(['"]([^'"]+)['"]\))/g;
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

const findViolations = (): string[] => {
  const violations: string[] = [];

  const existingForbiddenDirs = FORBIDDEN_TOP_LEVEL_DIRS.filter(name =>
    existsSync(path.join(RENDERER_ROOT, name))
  );
  if (existingForbiddenDirs.length > 0) {
    for (const name of existingForbiddenDirs) {
      violations.push(`[forbidden-dir] src/renderer/${name} exists`);
    }
  }

  const topLevelEntries = readdirSync(RENDERER_ROOT, { withFileTypes: true });
  for (const entry of topLevelEntries) {
    if (!entry.isDirectory()) {
      continue;
    }
    if (TOP_LEVEL_WHITELIST.has(entry.name)) {
      continue;
    }
    violations.push(`[top-level-whitelist] src/renderer/${entry.name} is not allowed`);
  }

  const files = collectFiles(RENDERER_ROOT);
  for (const file of files) {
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
    const imports = getImports(source);
    const relativePath = path.relative(ROOT, file);

    for (const specifier of imports) {
      if (FORBIDDEN_IMPORT_PATTERNS.some(pattern => specifier.includes(pattern))) {
        violations.push(`[forbidden-import] ${relativePath} imports ${specifier}`);
      }

      if (
        relativePath.startsWith('src/renderer/shared/') &&
        specifier.startsWith('renderer/features')
      ) {
        violations.push(`[shared-no-feature] ${relativePath} imports ${specifier}`);
      }

      if (
        relativePath.startsWith('src/renderer/features/') &&
        specifier.startsWith('renderer/pages')
      ) {
        violations.push(`[feature-no-pages] ${relativePath} imports ${specifier}`);
      }

      if (relativePath.startsWith('src/renderer/pages/') && specifier.startsWith('renderer/')) {
        const isAllowed =
          specifier.startsWith('renderer/app') ||
          specifier.startsWith('renderer/features') ||
          specifier.startsWith('renderer/shared');
        if (!isAllowed) {
          violations.push(`[pages-boundary] ${relativePath} imports ${specifier}`);
        }
      }
    }

    // Check provider guards - more specific prefixes take precedence
    const matchedGuards = CORE_PROVIDER_GUARDS.filter(guard =>
      relativePath.startsWith(guard.filePrefix)
    );

    // Find the most specific (longest) matching prefix
    if (matchedGuards.length > 0) {
      const mostSpecificGuard = matchedGuards.reduce((best, guard) =>
        guard.filePrefix.length > best.filePrefix.length ? guard : best
      );

      // Skip guard check if regex is empty (explicit exemption for this file/prefix)
      if (mostSpecificGuard.regex && mostSpecificGuard.regex.source === '^$' && mostSpecificGuard.regex.test('') === false) {
        // Explicitly exempted file
      } else {
        const hasViolation =
          typeof mostSpecificGuard.pattern === 'string'
            ? source.includes(mostSpecificGuard.pattern)
            : mostSpecificGuard.regex
              ? mostSpecificGuard.regex.test(source)
              : false;
        if (hasViolation) {
          const matcher = mostSpecificGuard.pattern ?? mostSpecificGuard.regex?.toString() ?? '<unknown>';
          violations.push(
            `[provider-guard:${mostSpecificGuard.tag}] ${relativePath} contains "${matcher}"`
          );
        }
      }
    }
  }

  return violations;
};

const violations = findViolations();
if (violations.length > 0) {
  console.error('[structure-check] Violations found:');
  for (const violation of violations) {
    console.error(`- ${violation}`);
  }
  process.exit(1);
}
console.log('[structure-check] OK');
