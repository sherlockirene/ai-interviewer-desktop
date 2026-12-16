# Storybook 固定尺寸长图截图工具实现计划

> **面向 AI 代理的工作者：** 必需子技能：使用 superpowers:subagent-driven-development（推荐）或 superpowers:executing-plans 逐任务实现此计划。步骤使用复选框（`- [ ]`）语法来跟踪进度。

**目标：** 提供一条可重复运行的命令，以固定桌面视口生成 Storybook 故事的全页长图。

**架构：** 在 `ai-interviewer` 子模块内用纯函数解析参数并构造 URL/输出路径，单独的 CLI 模块使用现有 Playwright 打开 Storybook iframe 并写入 PNG。默认输出到已被 Git 忽略的 `docs/verification/storybook-screenshots/`，不修改 Story UI，也不增加依赖。

截图时固定桌面视口为 1600 × 1000 CSS 像素；仅对 Playwright 中的 Storybook 外框移除视口强制高度、展开主滚动区，并从内容边界计算长图高度。隐藏的 `.sr-only` 辅助文本不参与高度计算，避免无效空白；不会改写 Story 源码。

**技术栈：** Node.js ESM、`node:test`、现有 Playwright Chromium。

---

## 文件与职责

- 创建 `scripts/storybookScreenshotOptions.mjs`：参数解析、story ID/URL 处理、尺寸常量、输出文件名。
- 创建 `scripts/storybookScreenshot.mjs`：启动 Chromium、等待 Storybook 稳定、保存全页截图并打印路径/尺寸。
- 创建 `scripts/storybookScreenshotOptions.test.mjs`：覆盖纯函数与 CLI 参数边界。
- 修改 `package.json`：新增 `storybook:screenshot` 和定向测试脚本。
- 创建 `docs/superpowers/plans/2026-10-15-storybook-screenshot.md`：本实现计划。

## 任务 1：先测试参数与 URL 规则

**文件：**
- 创建：`scripts/storybookScreenshotOptions.test.mjs`
- 将由后续步骤创建：`scripts/storybookScreenshotOptions.mjs`

- [x] **步骤 1：编写失败测试**

创建以下完整测试文件，验证 pnpm 分隔符、Storybook URL、主题保留、固定尺寸、输出名与参数错误：

```js
import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import {
  buildStorybookUrl,
  createScreenshotPath,
  parseScreenshotArgs,
  screenshotConfig,
} from './storybookScreenshotOptions.mjs';

test('story ID builds the fixed Storybook iframe URL with selected theme', () => {
  const options = parseScreenshotArgs([
    '--', '--theme', 'dark',
    'experimental-session-review-current-dimension-diagnosis--layout-comparison',
  ]);
  assert.equal(options.theme, 'dark');
  assert.equal(
    buildStorybookUrl(options.target, options.theme).toString(),
    'http://127.0.0.1:6009/iframe.html?id=experimental-session-review-current-dimension-diagnosis--layout-comparison&viewMode=story&globals=darkMode%3Adark',
  );
});

test('full Storybook URL keeps unrelated globals when theme changes', () => {
  const url = buildStorybookUrl(
    'http://127.0.0.1:6009/iframe.html?id=example&viewMode=story&globals=acceptanceScenario%3Anormal%3BdarkMode%3Alight',
    'dark',
  );
  assert.equal(url.searchParams.get('globals'), 'acceptanceScenario:normal;darkMode:dark');
});

test('desktop screenshot settings stay fixed', () => {
  assert.deepEqual(screenshotConfig, {
    width: 1600,
    height: 1000,
    deviceScaleFactor: 1.25,
  });
});

test('default output path is local, unique by time, and names the story and theme', () => {
  const output = createScreenshotPath({
    target: 'http://127.0.0.1:6009/iframe.html?id=example--dense-layout',
    theme: 'light',
    cwd: '/repo/ai-interviewer',
    now: new Date('2026-10-15T01:02:03.000Z'),
  });
  assert.equal(
    output,
    join('/repo/ai-interviewer', 'docs/verification/storybook-screenshots/example-dense-layout--light--20261015T010203Z.png'),
  );
});

test('explicit output is resolved from the command working directory', () => {
  const output = createScreenshotPath({
    target: 'example',
    theme: 'dark',
    output: 'tmp/review.png',
    cwd: '/repo/ai-interviewer',
  });
  assert.equal(output, '/repo/ai-interviewer/tmp/review.png');
});

test('missing target, unsupported theme, and unknown option fail clearly', () => {
  assert.throws(() => parseScreenshotArgs([]), /story ID or URL/i);
  assert.throws(() => parseScreenshotArgs(['--theme', 'sepia', 'example']), /light.*dark/i);
  assert.throws(() => parseScreenshotArgs(['--unexpected', 'example']), /unknown option/i);
});
```

- [x] **步骤 2：运行测试确认按预期失败**

运行：`pnpm -C ai-interviewer exec node --test scripts/storybookScreenshotOptions.test.mjs`

预期：测试因 `storybookScreenshotOptions.mjs` 尚不存在而失败；不是因语法错误或测试运行器故障。

- [x] **步骤 3：实现最小纯函数模块**

```js
import { extname, join, resolve } from 'node:path';

export const screenshotConfig = Object.freeze({
  width: 1600,
  height: 1000,
  deviceScaleFactor: 1.25,
});

export function parseScreenshotArgs(argv) {
  const tokens = argv.filter(token => token !== '--');
  const options = { target: undefined, theme: undefined, output: undefined };
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token === '--theme' || token === '--output') {
      const value = tokens[index + 1];
      if (!value || value.startsWith('--')) throw new Error(`${token} requires a value`);
      options[token === '--theme' ? 'theme' : 'output'] = value;
      index += 1;
    } else if (token.startsWith('--')) {
      throw new Error(`Unknown option: ${token}`);
    } else if (options.target) {
      throw new Error('Only one story ID or URL may be provided');
    } else {
      options.target = token;
    }
  }
  if (!options.target) throw new Error('Provide a Storybook story ID or URL');
  if (options.theme && !['light', 'dark'].includes(options.theme)) {
    throw new Error('--theme must be light or dark');
  }
  return options;
}

export function buildStorybookUrl(target, theme = 'light') {
  const url = /^https?:\/\//i.test(target)
    ? new URL(target)
    : new URL('http://127.0.0.1:6009/iframe.html');
  if (!/^https?:\/\//i.test(target)) {
    url.searchParams.set('id', target);
    url.searchParams.set('viewMode', 'story');
  }
  const globals = (url.searchParams.get('globals') ?? '')
    .split(';')
    .filter(value => value && !value.startsWith('darkMode:'));
  globals.push(`darkMode:${theme}`);
  url.searchParams.set('globals', globals.join(';'));
  return url;
}

export function createScreenshotPath({ target, theme, output, cwd, now }) {
  if (output) {
    const path = resolve(cwd, output);
    if (extname(path).toLowerCase() !== '.png') throw new Error('--output must end in .png');
    return path;
  }
  const id = /^https?:\/\//i.test(target)
    ? new URL(target).searchParams.get('id') ?? 'storybook-story'
    : target;
  const slug = id.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '');
  const timestamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  return join(cwd, 'docs/verification/storybook-screenshots', `${slug}--${theme}--${timestamp}.png`);
}
```

- [x] **步骤 4：运行测试确认通过**

运行：`pnpm -C ai-interviewer exec node --test scripts/storybookScreenshotOptions.test.mjs`

预期：参数/URL/尺寸测试全部通过；非法输入测试断言错误消息，而不是意外异常。

## 任务 2：实现并实测截图 CLI

**文件：**
- 创建：`scripts/storybookScreenshot.mjs`
- 修改：`package.json`
- 使用：`scripts/storybookScreenshotOptions.mjs`、`scripts/storybookScreenshotOptions.test.mjs`

- [x] **步骤 1：先运行任务 1 测试并确认通过**

运行：`pnpm -C ai-interviewer exec node --test scripts/storybookScreenshotOptions.test.mjs`

预期：纯函数回归测试全部通过，确保截图执行器建立在已验证的参数规则上。

- [x] **步骤 2：实现最小截图执行器**

```js
export async function captureStorybookScreenshot({ target, theme, output, cwd, now }) {
  const url = buildStorybookUrl(target, theme);
  const resolvedTheme = url.searchParams.get('globals')?.match(/(?:^|;)darkMode:(light|dark)/)?.[1] ?? 'light';
  const outputPath = createScreenshotPath({ target, theme: resolvedTheme, output, cwd, now });
  await mkdir(dirname(outputPath), { recursive: true });
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: screenshotConfig.width, height: screenshotConfig.height },
      deviceScaleFactor: screenshotConfig.deviceScaleFactor,
    });
    const response = await page.goto(url.toString(), { waitUntil: 'domcontentloaded' });
    if (!response?.ok()) throw new Error(`Storybook returned HTTP ${response?.status() ?? 'no response'}`);
    await page.locator('#storybook-root').waitFor({ state: 'visible', timeout: 20_000 });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map(image => image.complete
        ? Promise.resolve()
        : new Promise(resolve => {
            image.addEventListener('load', resolve, { once: true });
            image.addEventListener('error', resolve, { once: true });
          })));
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    await page.waitForTimeout(500);
    const png = await page.screenshot({ path: outputPath, fullPage: true, animations: 'disabled' });
    return {
      outputPath,
      url: url.toString(),
      width: png.readUInt32BE(16),
      height: png.readUInt32BE(20),
    };
  } finally {
    await browser.close();
  }
}
```

CLI 入口用 `parseScreenshotArgs(process.argv.slice(2))` 调用截图函数，打印绝对路径、像素宽高与 URL；捕获异常时输出简短错误和用法，并将 `process.exitCode` 设为 1。Chromium 缺失时提示运行 `pnpm exec playwright install chromium`。`package.json` 新增 `storybook:screenshot` 与 `test:storybook-screenshot`，后者执行 `node --test scripts/storybookScreenshotOptions.test.mjs`。

- [x] **步骤 3：运行定向测试与前端格式检查**

运行：
`pnpm -C ai-interviewer test:storybook-screenshot`
`pnpm -C ai-interviewer exec biome check scripts/storybookScreenshot.mjs scripts/storybookScreenshotOptions.mjs scripts/storybookScreenshotOptions.test.mjs`

预期：测试无失败，Biome 无格式或 lint 错误。

- [x] **步骤 4：运行 Storybook 长图验收**

运行：
`pnpm -C ai-interviewer storybook:screenshot -- experimental-session-review-current-dimension-diagnosis--layout-comparison`

预期：在本机实验 Storybook 运行时，命令生成非空 PNG；宽度为 2000 px（1600 CSS px × 1.25），高度覆盖整张故事页面；终端输出可点击的本机绝对路径。检查生成图像的尺寸和画面内容，再把截图附给用户。

验收结果：当前维度诊断亮/暗截图均为 2000 × 520 px；单题复盘完整 Story 截图为 2000 × 3633 px，包含内部滚动区的全部内容且没有无意义的长空白。

## 执行约束

- 只暂存/提交此次新增与修改文件；保留现有未提交 Story、截图和计划改动。
- 不修改父仓 `plan.md` 或子模块指针。
- 按用户要求在当前分支/工作区内执行，没有创建新工作区。
