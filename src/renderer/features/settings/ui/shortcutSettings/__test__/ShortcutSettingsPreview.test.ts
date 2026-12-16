// 中文：核对预览隔离样式与内存接口，不访问原生快捷键注册。
import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('正式快捷键布局保留来源对照，Story 不再维护平行样式', () => {
  const path = 'src/renderer/features/settings/ui/shortcutSettings/__storybooks__/ShortcutSettingsPreview.css';
  const css = readFileSync('src/renderer/globals.css', 'utf8');
  expect(css).toContain('.settings-workspace [data-shortcut-settings]');
  expect(css).toContain('@container settings-shortcuts');
  expect(css).toContain('content: attr(data-scope-label)');
  expect(existsSync(path)).toBe(false);
  const story = readFileSync('src/renderer/features/settings/ui/shortcutSettings/__storybooks__/ShortcutSettingsPreview.stories.tsx', 'utf8');
  expect(story).not.toContain('settings-shortcuts-preview');
  expect(story).not.toContain('ShortcutSettingsPreview.css');
});

it('快捷键动作图标与动作标题首行对齐', () => {
  const css = readFileSync('src/renderer/globals.css', 'utf8');
  const actionCellRule = css.match(
    /\.settings-workspace \[data-shortcut-cell="action"\]\s*\{([^}]+)\}/,
  )?.[1];

  expect(actionCellRule).toMatch(/align-items:\s*flex-start/);
});

it('演示保存返回真实新配置，恢复默认恢复全部动作', async () => {
  const demo = await import('../__storybooks__/shortcutPreviewApi').catch(() => null);
  expect(demo).not.toBeNull();
  if (!demo) return;
  const api = demo.createShortcutPreviewApi('normal');
  const original = await api.getConfig();
  expect(await api.getAllActions()).toHaveLength(11);
  const binding = { ...original.bindings[0], enabled: false };
  const result = await api.updateBinding(binding);
  expect(result.config?.bindings[0].enabled).toBe(false);
  expect((await api.resetDefaults()).bindings[0].enabled).toBe(true);
});

it('演示冲突被拒绝且不会覆盖原快捷键', async () => {
  const demo = await import('../__storybooks__/shortcutPreviewApi').catch(() => null);
  expect(demo).not.toBeNull();
  if (!demo) return;
  const api = demo.createShortcutPreviewApi('conflict');
  const original = await api.getConfig();
  const result = await api.updateBinding({ ...original.bindings[0], accelerator: 'Mod+Q' });
  expect(result.saved).toBe(false);
  expect(result.conflicts[0].affectedBindings).toContain(original.bindings[0].id);
  expect((await api.getConfig()).bindings[0].accelerator).toBe(original.bindings[0].accelerator);
});
