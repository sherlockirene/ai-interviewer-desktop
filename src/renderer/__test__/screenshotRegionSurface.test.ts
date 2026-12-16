// @vitest-environment jsdom
// 实际主题与选择器样式合并后，选区根画布仍必须透明。
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';

describe('region selector surface', () => {
  afterEach(() => {
    document.head.innerHTML = '';
    document.documentElement.removeAttribute('data-ui-theme');
    document.documentElement.removeAttribute('data-theme-mode');
  });
  it('overrides the shared theme canvas so the live desktop stays visible', () => {
    // 中文：移除只供 Tailwind 编译器消费的元数据，保留真实主题规则。
    const theme = readFileSync(
      'src/renderer/shared/ui/theme/theme.css',
      'utf8'
    ).replace(/@theme inline\s*\{[^}]*\}/g, '');
    const overlay = readFileSync(
      'src/renderer/screenshotRegion.css',
      'utf8'
    ).replace(/^@import.*$/gm, '');
    document.documentElement.setAttribute('data-ui-theme', '');
    document.documentElement.setAttribute('data-theme-mode', 'dark');
    const style = document.createElement('style');
    style.textContent = theme;
    document.head.appendChild(style);
    expect(
      getComputedStyle(document.documentElement).getPropertyValue(
        'color-scheme'
      )
    ).toBe('dark');
    const selectorStyle = document.createElement('style');
    selectorStyle.textContent = overlay;
    document.head.appendChild(selectorStyle);
    expect(getComputedStyle(document.documentElement).backgroundColor).toBe(
      'rgba(0, 0, 0, 0)'
    );
    expect(
      getComputedStyle(document.documentElement).getPropertyValue(
        'color-scheme'
      )
    ).toBe('normal');
    expect(getComputedStyle(document.body).backgroundColor).toBe(
      'rgba(0, 0, 0, 0)'
    );
  });
});
