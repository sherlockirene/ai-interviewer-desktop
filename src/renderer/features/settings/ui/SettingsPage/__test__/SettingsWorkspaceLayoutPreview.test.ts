// 中文：锁定预览布局的隔离作用域与宽度约束；实际像素边界另由浏览器验证。
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const cssPath = new URL(
  '../__storybooks__/SettingsWorkspaceLayoutPreview.css',
  import.meta.url
);
const readPreviewCss = () =>
  existsSync(cssPath) ? readFileSync(cssPath, 'utf8') : '';

describe('设置工作区限宽预览', () => {
  it('普通表单与服务区使用两种最大宽度', () => {
    const css = readPreviewCss();
    expect(css).toContain('--settings-form-width: 800px');
    expect(css).toContain('--settings-services-width: 1200px');
    expect(css).toContain('max-width: var(--settings-form-width)');
    expect(css).toContain('max-width: var(--settings-services-width)');
  });

  it('保留滚动区域留白且取消分组裁切', () => {
    const css = readPreviewCss();
    expect(css).toContain('padding: 28px 32px 48px');
    expect(css).toMatch(
      /\.settings-layout-preview \.settings-section-frame\s*\{[^}]*overflow: visible/s
    );
    expect(css).toContain('padding: 4px');
  });

  it('BYOK 表单独立限宽，卡片保持自然高度和窄屏回退', () => {
    const css = readPreviewCss();
    expect(css).toContain('max-width: 720px');
    expect(css).toContain('repeat(auto-fill, minmax(min(100%, 340px), 1fr))');
    expect(css).toContain('align-items: start');
    expect(css).toContain('@container settings-content (max-width: 600px)');
  });

  it('所有预览样式均有隔离前缀，不修改正式页面', () => {
    const css = readPreviewCss();
    expect(css).not.toBe('');
    const selectors = css.match(/[^{}]+(?=\{)/g) ?? [];
    for (const selector of selectors) {
      if (selector.trim().startsWith('@')) continue;
      expect(selector).toContain('.settings-layout-preview');
    }
  });

  it('凭据档案选择行也使用紧凑表单宽度', () => {
    const css = readPreviewCss();
    expect(css).toMatch(/div:has\(> label > select\)\s*\{\s*max-width: 720px/);
  });
});
