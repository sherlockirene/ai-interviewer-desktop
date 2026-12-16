import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import * as ts from 'typescript';
import {
  ACCEPTANCE_GAPS,
  ACCEPTANCE_SCENES,
} from '../src/renderer/dev/storybook/fullApplicationAcceptanceMatrix';
import {
  checkAcceptanceDependencies,
  checkAcceptanceEntryCoverage,
  inspectAcceptanceSource,
  readProductionAcceptanceEntries,
} from './acceptanceDependencyGuard';
import {
  ACCEPTANCE_SHARED_MODULES,
  ACCEPTANCE_STORY_ENTRIES,
  ACCEPTANCE_STYLES,
} from './acceptanceModulePolicy';

const root = process.cwd();
const issues: string[] = [];

const readSource = (path: string): string =>
  readFileSync(resolve(root, path), 'utf8');

// 中文：直接读取正式入口；不能解析的结构必须失败，不沿用旧清单放行。
try {
  const productionEntries = readProductionAcceptanceEntries({
    routes: readSource('src/renderer/app/routes.tsx'),
    settingsFrame: readSource(
      'src/renderer/app/SettingsPageNavigationFrame.tsx'
    ),
    settingsSections: readSource(
      'src/renderer/features/settings/ui/SettingsPage/SettingsPageSections.tsx'
    ),
    settingsPage: readSource(
      'src/renderer/features/settings/ui/SettingsPage.tsx'
    ),
  });
  issues.push(
    ...checkAcceptanceEntryCoverage(
      productionEntries,
      Object.values(ACCEPTANCE_SCENES),
      ACCEPTANCE_GAPS
    )
  );
} catch (error) {
  issues.push(error instanceof Error ? error.message : String(error));
}

const getModuleSpecifiers = (path: string, source: string): string[] =>
  inspectAcceptanceSource(path, source).imports;

const collectRendererFiles = (directory: string): string[] => {
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolutePath = join(directory, entry.name);
    const relativePath = relative(root, absolutePath).replaceAll('\\', '/');
    if (entry.isDirectory()) {
      if (
        entry.name.startsWith('__') ||
        relativePath.includes('/videoStories/') ||
        relativePath.includes('/experimentalStories/') ||
        relativePath.includes('/dev/storybook/')
      ) {
        continue;
      }
      files.push(...collectRendererFiles(absolutePath));
      continue;
    }
    if (
      /\.(?:ts|tsx|js|jsx)$/.test(entry.name) &&
      !/\.(?:stories|story|test|spec)\.[^.]+$/.test(entry.name)
    ) {
      files.push(absolutePath);
    }
  }
  return files;
};

const assertExactStoryEntry = (
  configPath: string,
  expectedEntries: readonly string[]
): void => {
  const source = readSource(configPath);
  const storyArray = source.match(/stories\s*:\s*\[([\s\S]*?)\]/)?.[1];
  const entries = storyArray
    ? [...storyArray.matchAll(/['"]([^'"]+)['"]/g)].map(match => match[1])
    : [];
  if (
    entries.length !== expectedEntries.length ||
    entries.some((entry, index) => entry !== expectedEntries[index])
  ) {
    issues.push(
      `${configPath} 必须且只能加载登记的生产验收入口，当前为：${entries.join(', ') || '无'}`
    );
  }
};

const acceptanceEntries = ACCEPTANCE_STORY_ENTRIES.map(entry => `../${entry}`);
assertExactStoryEntry('.storybook-acceptance/main.ts', acceptanceEntries);

const tsconfig = ts.readConfigFile(
  resolve(root, 'tsconfig.json'),
  ts.sys.readFile
);
const compilerOptions = ts.parseJsonConfigFileContent(
  tsconfig.config,
  ts.sys,
  root
).options;
const dependencyEntries = [
  ...ACCEPTANCE_STORY_ENTRIES,
  '.storybook-acceptance/main.ts',
  '.storybook-acceptance/preview.ts',
  '.storybook-acceptance/vitest.setup.ts',
  'vitest.acceptance.config.ts',
  'vitest.acceptance-framework.config.ts',
].map(entry => resolve(root, entry));
const allowedModules = [
  ...dependencyEntries,
  ...ACCEPTANCE_SHARED_MODULES.map(entry => resolve(root, entry)),
];
issues.push(
  ...checkAcceptanceDependencies(
    dependencyEntries,
    path => {
      const inspection = inspectAcceptanceSource(
        path,
        readFileSync(path, 'utf8')
      );
      issues.push(...inspection.issues);
      return inspection.imports;
    },
    (specifier, from) => {
      const resolved = ts.resolveModuleName(
        specifier,
        from,
        compilerOptions,
        ts.sys
      ).resolvedModule?.resolvedFileName;
      const relativeFile = specifier.startsWith('.')
        ? resolve(dirname(from), specifier)
        : undefined;
      const local =
        resolved ??
        (relativeFile && existsSync(relativeFile) ? relativeFile : undefined);
      if (!local || local.includes('/node_modules/')) return undefined;
      const framework =
        /\/dev\/storybook\/|\/app\/__storybooks__\/|\/\.storybook-acceptance\//.test(
          from
        );
      if (
        framework &&
        local.endsWith('.css') &&
        !ACCEPTANCE_STYLES.some(style => local === resolve(root, style))
      )
        issues.push(`${from} 不得载入验收专用产品样式：${specifier}`);
      return local;
    },
    allowedModules
  )
);

const experimentConfig = readSource('.storybook-experiments/main.ts');
if (
  !experimentConfig.includes(
    '../src/renderer/experimentalStories/**/*.stories.'
  ) ||
  experimentConfig.includes('FullApplicationAcceptance')
) {
  issues.push('.storybook-experiments/main.ts 必须只扫描实验 Story 目录');
}

const acceptancePreviewModules = getModuleSpecifiers(
  '.storybook-acceptance/preview.ts',
  readSource('.storybook-acceptance/preview.ts')
);
for (const specifier of acceptancePreviewModules) {
  if (
    specifier.includes('experimentalStories') ||
    specifier.includes('.storybook/preview') ||
    specifier.includes('ensureStorybookAppMock')
  ) {
    issues.push(`验收预览不得继承通用/实验装饰器：${specifier}`);
  }
}

const acceptanceStoryPath =
  'src/renderer/app/__storybooks__/FullApplicationAcceptance.stories.tsx';
for (const specifier of getModuleSpecifiers(
  acceptanceStoryPath,
  readSource(acceptanceStoryPath)
)) {
  if (
    /experimentalStories|videoStories|Prototype|StorybookExamples/.test(
      specifier
    )
  ) {
    issues.push(`验收 Story 不得导入原型/实验模块：${specifier}`);
  }
}

for (const filePath of collectRendererFiles(resolve(root, 'src/renderer'))) {
  const source = readFileSync(filePath, 'utf8');
  for (const specifier of getModuleSpecifiers(filePath, source)) {
    if (specifier.includes('experimentalStories')) {
      issues.push(
        `${relative(root, filePath)} 不得将实验 Story 导入正式 renderer：${specifier}`
      );
    }
  }
}

if (issues.length > 0) {
  process.stderr.write(`${issues.map(issue => `- ${issue}`).join('\n')}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write('Storybook 验收与实验依赖边界检查通过。\n');
}
