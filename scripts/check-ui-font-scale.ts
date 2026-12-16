// 中文：阻止正式界面重新引入绕过全局字号档位的孤立字号。
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

/** 中文：Storybook、测试、演示和视频样例不属于正式界面字号审计范围。 */
const EXCLUDED_PATH_SEGMENTS = new Set([
  '__test__',
  '__storybooks__',
  'dev',
  'videoStories',
  'StorybookExamples',
]);

/** 中文：图表保留数值基准字号，但必须经过共享容器缩放后再交给 ECharts。 */
const SCALED_CHART_BASE_FONT_SIZE_PATHS = [
  /\/shared\/ui\/primitives\/charts\/[^/]+\.tsx$/,
  /\/features\/reviewPlan\/ui\/(?:overview\/(?:ReviewPlanFutureLoad|ReviewQueueSummary)|growth\/CardGrowthTrendChart)\.tsx$/,
  /\/(?:experimentalStories|features\/interview\/ui\/reviewInsights)\/InterviewerSession(?:CoverageDonut|MetricDonut|RiskSeverityDonut)\.tsx$/,
];

/** 中文：代码片段的编辑器预览保留固定字号，不属于普通界面文本。 */
const FIXED_NUMERIC_FONT_PATHS = [/\/shared\/ui\/primitives\/Markdown\.tsx$/];

/** 中文：递归收集正式渲染源码，排除非产品演示目录。 */
const collectRendererFiles = (directory: string): string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      return EXCLUDED_PATH_SEGMENTS.has(entry.name)
        ? []
        : collectRendererFiles(path);
    }
    if (
      !/\.(?:ts|tsx|css)$/.test(entry.name) ||
      entry.name.endsWith('.stories.tsx')
    ) {
      return [];
    }
    return [path];
  });

const rendererRoot = resolve('src/renderer');
const chartFrameSource = readFileSync(
  resolve(rendererRoot, 'shared/ui/primitives/charts/ChartFrame.tsx'),
  'utf8'
);
const typographyTokens = readFileSync(
  resolve(rendererRoot, 'shared/ui/theme/interfaceTypography.css'),
  'utf8'
);
const failures: string[] = [];
const usedPixelSizes = new Set<string>();

if (
  !chartFrameSource.includes('readChartTypography') ||
  !chartFrameSource.includes('applyChartTypography')
) {
  failures.push('共享 ChartFrame 必须读取并应用全局字体与字号比例');
}

for (const path of collectRendererFiles(rendererRoot)) {
  const source = readFileSync(path, 'utf8');
  const relativePath = `/${relative(rendererRoot, path).replaceAll('\\', '/')}`;
  if (/\btext-\[\d+(?:\.\d+)?px\]/.test(source)) {
    failures.push(`${relativePath}: 使用了未接入字号变量的 Tailwind 像素字号`);
  }

  for (const match of source.matchAll(
    /text-\[length:var\(--ui-font-size-(\d+(?:\.\d+)?)px\)\]/g
  )) {
    usedPixelSizes.add(match[1]);
  }

  if (/font-size\s*:\s*\d+(?:\.\d+)?px/i.test(source)) {
    failures.push(`${relativePath}: CSS font-size 必须引用全局字号变量`);
  }
  if (
    /fontSize\s*:\s*(?:['"]\d+(?:\.\d+)?px['"]|\d+(?:\.\d+)?\b)/.test(source)
  ) {
    const isScaledChartBase = SCALED_CHART_BASE_FONT_SIZE_PATHS.some(pattern =>
      pattern.test(relativePath)
    );
    const isFixedVisualFont = FIXED_NUMERIC_FONT_PATHS.some(pattern =>
      pattern.test(relativePath)
    );
    if (isScaledChartBase && !/\bChartFrame\b/.test(source)) {
      failures.push(
        `${relativePath}: 图表基准字号必须通过共享 ChartFrame 适配`
      );
    } else if (!isScaledChartBase && !isFixedVisualFont) {
      failures.push(
        `${relativePath}: 行内字号必须使用全局变量或登记为固定视觉内容`
      );
    }
  }
}

for (const size of usedPixelSizes) {
  if (!typographyTokens.includes(`--ui-font-size-${size}px:`)) {
    failures.push(`字号 ${size}px 已被引用，但未在全局字号表中定义`);
  }
}

if (failures.length > 0) {
  process.stderr.write(
    `${failures.map(message => `- ${message}`).join('\n')}\n`
  );
  process.exitCode = 1;
} else {
  process.stdout.write(
    `全局字号检查通过：${collectRendererFiles(rendererRoot).length} 个正式源码文件，${usedPixelSizes.size} 档像素字号均已接入；图表基准字号由共享容器缩放。\n`
  );
}
