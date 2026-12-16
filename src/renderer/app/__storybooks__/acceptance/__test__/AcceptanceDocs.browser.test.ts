// 中文：真实浏览器验证 Docs 的独立滚动，不让生产全局 overflow 隐藏说明下半部。
import { existsSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AcceptanceMatrixDocs } from '../AcceptanceMatrixDocs';

describe('验收 Docs 小窗口', () => {
  it('800×600 与 480×500 可滚动读到末尾，Canvas 保持生产滚动规则', async () => {
    const browser = await chromium.launch({channel:process.env.ACCEPTANCE_BROWSER_CHANNEL || 'chrome'});
    try {
      const page = await browser.newPage();
      const productionStyles = readFileSync('output.tailwind.css', 'utf8');
      const docsPath = '.storybook-acceptance/docs.css';
      const docsStyles = existsSync(docsPath) ? readFileSync(docsPath, 'utf8') : '';
      for (const viewport of [{width:800,height:600}, {width:480,height:500}]) {
        await page.setViewportSize(viewport);
        await page.setContent(`<style>${productionStyles}\n${docsStyles}</style><div id="storybook-docs"><div class="sbdocs-wrapper">${renderToStaticMarkup(createElement(AcceptanceMatrixDocs))}</div></div>`);
        const root = page.locator('#storybook-docs');
        expect(await root.evaluate(el => getComputedStyle(el).overflowY)).toBe('auto');
        await page.mouse.move(viewport.width/2, viewport.height/2);
        await page.mouse.wheel(0, 5000);
        await page.waitForFunction(() => {
          const root = document.querySelector('#storybook-docs')!;
          return root.scrollTop + root.clientHeight >= root.scrollHeight - 2;
        });
        const end = await page.getByRole('heading', {name:'如何验收'}).boundingBox();
        expect(end && end.y >= 0 && end.y < viewport.height).toBe(true);
        expect(await page.locator('body').evaluate(el => getComputedStyle(el).overflowY)).toBe('hidden');
      }
      await page.setContent('<div id="storybook-root"></div>');
      await page.addStyleTag({content:productionStyles + docsStyles});
      expect(await page.locator('body').evaluate(el => getComputedStyle(el).overflowY)).toBe('hidden');
    } finally { await browser.close(); }
  }, 30000);
});
