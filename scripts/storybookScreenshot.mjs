#!/usr/bin/env node
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, parse, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromium } from 'playwright';

import {
  buildStorybookUrl,
  calculateCaptureHeight,
  createScreenshotPath,
  parseScreenshotArgs,
  screenshotConfig,
} from './storybookScreenshotOptions.mjs';

const usage =
  '用法：pnpm storybook:screenshot -- <Storybook 故事 ID 或 URL> [--theme light|dark] [--output 文件.png]';

const waitForPageAssets = async page => {
  await page
    .locator('#storybook-root')
    .waitFor({ state: 'visible', timeout: 30_000 });
  await page.waitForFunction(
    () => document.querySelector('#storybook-root')?.childNodes.length > 0,
    undefined,
    { timeout: 30_000 }
  );
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images].map(
        image =>
          image.complete ||
          new Promise(resolve => {
            image.addEventListener('load', resolve, { once: true });
            image.addEventListener('error', resolve, { once: true });
          })
      )
    );
    await new Promise(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(resolve))
    );
  });
  // Allow canvas-based charts to finish their entrance animation before capture.
  await page.waitForTimeout(800);
};

const readThemeFromUrl = url =>
  url.searchParams
    .get('globals')
    ?.match(/(?:^|;)darkMode:(light|dark)(?:;|$)/)?.[1] ?? 'light';

const launchBrowser = async () => {
  const launchOptions = [
    { headless: true },
    { headless: true, channel: 'chromium' },
    { headless: true, channel: 'chrome' },
  ];
  let lastError;
  for (const options of launchOptions) {
    try {
      return await chromium.launch(options);
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(
    `找不到可用的 Chromium/Chrome。请运行 pnpm exec playwright install chromium，或安装 Google Chrome。${lastError instanceof Error ? `\n${lastError.message}` : ''}`,
    { cause: lastError }
  );
};

const writeWithoutOverwriting = async (initialPath, png) => {
  const parsed = parse(initialPath);
  let candidate = initialPath;
  let collisionIndex = 1;
  while (true) {
    try {
      await writeFile(candidate, png, { flag: 'wx' });
      return candidate;
    } catch (error) {
      if (error?.code !== 'EEXIST') throw error;
      candidate = resolve(
        parsed.dir,
        `${parsed.name}-${collisionIndex}${parsed.ext}`
      );
      collisionIndex += 1;
    }
  }
};

const normalizeStorybookFrame = async page => {
  await page.addStyleTag({
    content: `
      html,
      body,
      .sb-show-main,
      #storybook-root {
        height: auto !important;
        min-height: 0 !important;
        overflow: visible !important;
      }

      .sr-only {
        display: none !important;
      }
    `,
  });
  const normalized = await page.evaluate(viewportHeight => {
    const root = document.querySelector('#storybook-root');
    const storyCanvas =
      root?.children.length === 1 ? root.firstElementChild : null;

    let collapsedStoryCanvas = false;
    if (storyCanvas) {
      const style = getComputedStyle(storyCanvas);
      if (
        style.display === 'block' &&
        Number.parseFloat(style.minHeight) >= viewportHeight - 1
      ) {
        storyCanvas.style.setProperty('min-height', '0px', 'important');
        collapsedStoryCanvas = true;
      }
    }

    const scrollContainers = [...(root?.querySelectorAll('*') ?? [])].filter(
      element => {
        if (element.classList.contains('sr-only')) return false;
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return (
          rect.width >= innerWidth * 0.65 &&
          rect.height >= viewportHeight * 0.6 &&
          element.scrollHeight > element.clientHeight + 80 &&
          ['auto', 'scroll', 'hidden'].includes(style.overflowY)
        );
      }
    );
    for (const element of scrollContainers) {
      element.style.setProperty('height', 'auto', 'important');
      element.style.setProperty('max-height', 'none', 'important');
      element.style.setProperty('overflow', 'visible', 'important');
      element.style.setProperty('flex', 'none', 'important');
    }

    return {
      collapsedStoryCanvas,
      expandedScrollContainers: scrollContainers.length,
    };
  }, screenshotConfig.height);
  await page.evaluate(
    () =>
      new Promise(resolve =>
        requestAnimationFrame(() => requestAnimationFrame(resolve))
      )
  );
  return normalized;
};

const measureStoryContent = async page =>
  page.evaluate(() => {
    const root = document.querySelector('#storybook-root');
    if (!root) return [];

    return [root, ...root.querySelectorAll('*')].map(element => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return {
        bottom: rect.bottom,
        minHeight: Number.parseFloat(style.minHeight) || 0,
        scrollHeight: element.scrollHeight,
        clientHeight: element.clientHeight,
        isRoot: element === root,
        isHidden:
          element.classList.contains('sr-only') ||
          style.display === 'none' ||
          style.visibility === 'hidden',
      };
    });
  });

/** Captures a fixed-width Storybook PNG cropped to the complete story content. */
export async function captureStorybookScreenshot({
  target,
  theme,
  output,
  cwd = process.cwd(),
  now = new Date(),
}) {
  const url = buildStorybookUrl(target, theme);
  const resolvedTheme = readThemeFromUrl(url);
  const requestedPath = createScreenshotPath({
    target,
    theme: resolvedTheme,
    output,
    cwd,
    now,
  });
  await mkdir(dirname(requestedPath), { recursive: true });

  const browser = await launchBrowser();

  try {
    const page = await browser.newPage({
      viewport: {
        width: screenshotConfig.width,
        height: screenshotConfig.height,
      },
      deviceScaleFactor: screenshotConfig.deviceScaleFactor,
    });
    page.setDefaultNavigationTimeout(30_000);
    const response = await page.goto(url.toString(), {
      waitUntil: 'domcontentloaded',
    });
    if (!response?.ok()) {
      throw new Error(
        `Storybook 返回 HTTP ${response?.status() ?? '无响应'}：${url}`
      );
    }

    await waitForPageAssets(page);
    const { collapsedStoryCanvas } = await normalizeStorybookFrame(page);
    const captureHeight = calculateCaptureHeight(
      await measureStoryContent(page)
    );
    if (collapsedStoryCanvas) {
      await page.evaluate(height => {
        document
          .querySelector('#storybook-root')
          ?.firstElementChild?.style.setProperty(
            'min-height',
            `${height}px`,
            'important'
          );
      }, captureHeight);
    } else if (captureHeight > screenshotConfig.height) {
      await page.evaluate(() => {
        document.body.style.setProperty('padding-bottom', '24px', 'important');
      });
    }
    const screenshotOptions =
      captureHeight <= screenshotConfig.height
        ? {
            clip: {
              x: 0,
              y: 0,
              width: screenshotConfig.width,
              height: captureHeight,
            },
          }
        : { fullPage: true };
    const png = await page.screenshot({
      ...screenshotOptions,
      animations: 'disabled',
      type: 'png',
    });
    let outputPath = requestedPath;
    if (output) {
      await writeFile(requestedPath, png);
    } else {
      outputPath = await writeWithoutOverwriting(requestedPath, png);
    }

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

const main = async () => {
  try {
    const options = parseScreenshotArgs(process.argv.slice(2));
    const result = await captureStorybookScreenshot(options);
    console.log(`截图已保存：${result.outputPath}`);
    console.log(`图像尺寸：${result.width} × ${result.height} px`);
    console.log(`Storybook：${result.url}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    console.error(usage);
    process.exitCode = 1;
  }
};

if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === resolve(process.argv[1])
) {
  await main();
}
