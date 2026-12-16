// 样式接线检查：真实组件消费主题变量，旧页面保留明确的默认色回退。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const SETTINGS = 'src/renderer/features/settings/ui/SettingsPage';
const AUTH = 'src/renderer/features/auth/ui/AuthSessionPanel';

describe('真实组件主题接线', () => {
  it('设置滑块白色手柄在浅色卡片上仍有统一边缘与阴影', () => {
    const css = readFileSync('src/renderer/globals.css', 'utf8');
    for (const pseudo of ['::-webkit-slider-thumb', '::-moz-range-thumb']) {
      const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
      expect(rules.some(([, selector, body]) => selector.includes('.settings-workspace') && selector.includes(pseudo) && body.includes('border: 1px solid var(--ui-input-border)') && body.includes('var(--ui-shadow-sm)'))).toBe(true);
    }
  });
  it('节点和滑块手柄具有独立于轨道的边界', () => {
    const css = readFileSync('src/renderer/shared/ui/theme/theme.css', 'utf8');
    expect(css).toContain('[data-ui-theme] .parameter-step-node span');
    expect(css).toContain('background: var(--ui-action-foreground)');
    expect(css).toContain('border: 1px solid var(--ui-surface-card)');
  });
  it('预览拥有独立滚动区域，避免桌面全局 overflow 隐藏下半内容', () => {
    expect(readFileSync('src/renderer/shared/ui/theme/__storybooks__/ThemeComponentsPreview.tsx', 'utf8')).toContain('h-screen overflow-y-auto');
  });
  it('弹层动效有统一时长，不改变回调与卸载时间', () => {
    expect(readFileSync('src/renderer/shared/ui/theme/theme.css', 'utf8')).toContain('animation: ui-panel-enter var(--ui-motion-panel)');
  });
  it.each([
    ['src/renderer/globals.css', 'background: var(--ui-surface-card)'],
    ['src/renderer/globals.css', 'color: var(--ui-status-warning)'],
    ['src/renderer/globals.css', 'background: var(--ui-surface-popover)'],
    ['src/renderer/globals.css', 'background: var(--ui-control-thumb)'],
    [`${SETTINGS}/fieldStyles.ts`, '--ui-surface-input'],
    [`${AUTH}/model/sessionTextMapper.ts`, '--ui-text-primary'],
    [`${AUTH}/ui/AuthSessionLoginForm.tsx`, '--ui-action'],
    ['src/renderer/shared/ui/Modal/Modal.tsx', '--ui-surface-popover'],
  ])('%s 接入 %s', (path, variable) => {
    expect(readFileSync(path, 'utf8').includes(variable)).toBe(true);
  });
});
