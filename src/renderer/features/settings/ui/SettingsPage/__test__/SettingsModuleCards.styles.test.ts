// 中文：正式设置和 Story 共用卡片样式，避免视觉验收只在原型中生效。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('正式设置模块卡片样式', () => {
  it('全局规则覆盖功能容器，预览不再重复维护设置布局', () => {
    const styles = readFileSync('src/renderer/globals.css', 'utf8');
    const preview = readFileSync('src/renderer/features/settings/ui/SettingsPage/__storybooks__/mainAccountEntryPreview.css', 'utf8');
    expect(styles).toContain('.settings-workspace [data-settings-module-card]');
    expect(styles).toContain('max-width: 720px');
    expect(styles).toContain('max-width: 1120px');
    expect(preview).not.toContain('.settings-workspace-content');
    expect(preview).not.toContain('[data-settings-module-card]');
  });
  it('正式账户菜单和完整信息只使用共用样式，不依赖 Story 根节点', () => {
    const styles = readFileSync('src/renderer/globals.css', 'utf8');
    const preview = readFileSync('src/renderer/features/settings/ui/SettingsPage/__storybooks__/mainAccountEntryPreview.css', 'utf8');
    expect(styles).toContain('.settings-account-entry[data-account-summary="plan"]');
    expect(styles).toContain('.settings-account-details');
    expect(preview).not.toContain('.settings-account-entry');
    expect(preview).not.toContain('.main-account-preview-details');
  });

  it('共享正文编辑器保留垂直缩放，并绘制贴边长短斜线手柄', () => {
    const styles = readFileSync('src/renderer/globals.css', 'utf8');
    expect(styles).toContain('[data-rich-text-editor-shell] textarea::-webkit-resizer');
    expect(styles).toContain('[data-rich-text-resize-grip]');
    expect(styles).toContain('M1 10L10 1M6 10L10 6');
    const resizerRule = styles.match(
      /\[data-rich-text-editor-shell\] textarea::-webkit-resizer\s*\{([^}]*)\}/
    )?.[1];
    expect(resizerRule).toBeDefined();
    expect(resizerRule).toContain('width: 11px;');
    expect(resizerRule).toContain('height: 11px;');
    expect(resizerRule).toContain('background: transparent;');
    expect(styles).toContain('mask-position: right bottom;');
  });

  it('设置区通用 textarea 高度规则不覆盖自动适配的共享正文编辑器', () => {
    const styles = readFileSync('src/renderer/globals.css', 'utf8').replace(
      /\s+/g,
      ' '
    );
    expect(styles).toContain(
      '.settings-compact-rows [data-settings-section-frame] textarea:not([data-rich-text-inline-editor])'
    );
  });
});
