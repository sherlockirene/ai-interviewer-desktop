// 中文：从正式应用宣传 Story 自动生成官网首屏工作台截图。
import { createReadStream } from 'node:fs';
import { mkdir, realpath, stat } from 'node:fs/promises';
import {
  type IncomingMessage,
  type ServerResponse,
  createServer,
} from 'node:http';
import type { AddressInfo } from 'node:net';
import { dirname, extname, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const STORY_ID = 'marketing-product-stage--application';
const HOST = '127.0.0.1';
const VIEWPORT = { width: 1440, height: 900 };
const MIME_TYPES: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

/** 将 Storybook 静态构建安全地作为本机只读预览提供给截图浏览器。 */
export function createMarketingPreviewServer(buildDirectory: string) {
  const server = createServer((request, response) => {
    void sendStaticFile(buildDirectory, request, response);
  });
  return server;
}

async function sendStaticFile(
  buildDirectory: string,
  request: IncomingMessage,
  response: ServerResponse
) {
  try {
    const root = await realpath(buildDirectory);
    const pathname = decodeURIComponent(
      new URL(request.url ?? '/', 'http://localhost').pathname
    );
    const candidate = resolve(
      root,
      `.${pathname === '/' ? '/index.html' : pathname}`
    );
    if (candidate !== root && !candidate.startsWith(`${root}${sep}`)) {
      response.writeHead(403).end();
      return;
    }
    const file = await realpath(candidate);
    if (file !== root && !file.startsWith(`${root}${sep}`)) {
      response.writeHead(403).end();
      return;
    }
    if (!(await stat(file)).isFile()) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {
      'content-type': MIME_TYPES[extname(file)] ?? 'application/octet-stream',
      'cache-control': 'no-store',
    });
    createReadStream(file).pipe(response);
  } catch {
    response.writeHead(404).end();
  }
}

async function capturePoster() {
  const root = process.cwd();
  const buildDirectory = resolve(root, 'storybook-static-marketing');
  const posterPath = resolve(
    root,
    '../interviewer_back/packages/web/public/marketing/software-landing.png'
  );
  const server = createMarketingPreviewServer(buildDirectory);
  await new Promise<void>((resolveListen, reject) => {
    server.once('error', reject);
    server.listen(0, HOST, resolveListen);
  });
  const address = server.address() as AddressInfo;
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
  try {
    browser = await launchBrowser();
    const page = await browser.newPage({
      viewport: VIEWPORT,
      deviceScaleFactor: 1,
      reducedMotion: 'reduce',
    });
    const pageErrors: string[] = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    const url = `http://${HOST}:${address.port}/iframe.html?id=${STORY_ID}&viewMode=story`;
    const response = await page.goto(url, { waitUntil: 'domcontentloaded' });
    if (!response?.ok())
      throw new Error(
        `正式应用宣传 Story 加载失败：HTTP ${response?.status() ?? '无响应'}`
      );
    await page
      .locator('[data-product-tour="empty-interview"]')
      .waitFor({ state: 'visible', timeout: 30_000 });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise(resolveFrame =>
        requestAnimationFrame(() => requestAnimationFrame(resolveFrame))
      );
    });
    await page.waitForTimeout(250);
    if (pageErrors.length > 0)
      throw new Error(`正式应用宣传 Story 出错：${pageErrors.join('；')}`);
    await mkdir(dirname(posterPath), { recursive: true });
    await page.screenshot({
      path: posterPath,
      animations: 'disabled',
      fullPage: false,
      type: 'png',
    });
    process.stdout.write(`官网首屏图已从正式应用 Story 更新：${posterPath}\n`);
  } finally {
    await browser?.close();
    await new Promise<void>((resolveClose, reject) =>
      server.close(error => (error ? reject(error) : resolveClose()))
    );
  }
}

async function launchBrowser() {
  const options = [
    { headless: true },
    { headless: true, channel: 'chromium' as const },
    { headless: true, channel: 'chrome' as const },
  ];
  let lastError: unknown;
  for (const option of options) {
    try {
      return await chromium.launch(option);
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(
    `官网首屏截图需要 Playwright Chromium 或本机 Chrome。请运行 pnpm exec playwright install chromium.${lastError instanceof Error ? `\n${lastError.message}` : ''}`,
    { cause: lastError }
  );
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : undefined;
if (invokedPath && import.meta.url === pathToFileURL(invokedPath).href) {
  void capturePoster().catch(error => {
    process.stderr.write(
      `${error instanceof Error ? error.message : String(error)}\n`
    );
    process.exitCode = 1;
  });
}
