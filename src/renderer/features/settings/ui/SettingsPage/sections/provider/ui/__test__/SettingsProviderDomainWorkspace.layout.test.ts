// 中文：锁定服务卡片自动换行、同排自然等高和底部操作对齐，不设置固定高度。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('settings service cards responsive layout', () => {
  it('uses automatic columns with a narrow-window fallback and equal row height', () => {
    const css = readFileSync(new URL('../SettingsProviderDomainWorkspace.css', import.meta.url), 'utf8');
    expect(css).toMatch(/repeat\(auto-fill,\s*minmax\(min\(100%,\s*340px\),\s*1fr\)\)/);
    expect(css).toContain('align-items: stretch');
    const cardGrid = css.match(/\.settings-service-cards\s*\{([^}]+)\}/)?.[1];
    expect(cardGrid).toBeDefined();
    expect(cardGrid).not.toMatch(/(?:^|;)\s*(?:min-)?height:\s*\d+px/m);
    expect(css).toContain('flex-wrap: wrap');
  });

  it('uses a compact segmented control instead of a full-width underline', () => {
    const css = readFileSync(new URL('../SettingsProviderDomainWorkspace.css', import.meta.url), 'utf8');
    expect(css).not.toContain('grid-template-columns: repeat(4, minmax(0, 1fr))');
    expect(css).toContain('border-radius: 999px');
    expect(css).toMatch(/\.settings-service-tabs button\[aria-selected="true"\]\s*\{[^}]*background:/s);
    expect(css).not.toContain('border-bottom-color');
  });

  it('keeps provider cards and their selected outlines away from clipped edges', () => {
    const css = readFileSync(new URL('../SettingsProviderDomainWorkspace.css', import.meta.url), 'utf8');
    expect(css).toContain('padding: 4px 8px 10px');
  });
});
