// @vitest-environment jsdom
// 中文：核对正式控件的预览接线与原有功能，不复制字段实现。
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { existsSync, readFileSync } from 'node:fs';
import type { ComponentType } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it } from 'vitest';
import workspace from '../__storybooks__/SettingsUtilityRowsPreview.stories';
import { SETTINGS_PAGE_TEXT } from '../text/settingsPageText';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';

/** 中文：测试恢复流式设置，避免预设/禁用用例影响其他用例。 */
const initialStreamSettings = { ...useSettingsStore.getState().streamThrottleSettings };
afterEach(() => {
  cleanup();
  useSettingsStore.setState({ streamThrottleSettings: initialStreamSettings });
});

/** 中文：args 仅控制正式页面的展示和隔离示例值。 */
function show(args: Record<string, unknown> = {}) {
  const Render = workspace.render as unknown as ComponentType<Record<string, unknown>>;
  return render(<MemoryRouter><Render {...workspace.args} {...args} /></MemoryRouter>);
}

it('通用展示回调更新透明度、语言和置顶，不是无效演示控件', () => {
  show();
  const opacity = screen.getByRole('slider');
  fireEvent.change(opacity, { target: { value: '75' } });
  expect((opacity as HTMLInputElement).value).toBe('75');
  const language = screen.getByRole('combobox');
  fireEvent.change(language, { target: { value: 'en' } });
  expect((language as HTMLSelectElement).value).toBe('en');
  const pinned = screen.getByLabelText(/Always on top|始终置顶/i) as HTMLInputElement;
  fireEvent.click(pinned);
  expect(pinned.checked).toBe(true);
});

it('高级页保留预设、间隔、诊断开关与日志入口，间隔有可访问名称', () => {
  show({ initialSectionId: 'diagnostics' });
  const text = SETTINGS_PAGE_TEXT.advanced.streamThrottle;
  expect(screen.getByRole('button', { name: text.presets.balanced })).toBeDefined();
  expect(screen.getByLabelText(text.contentIntervalLabel)).toBeDefined();
  expect(screen.getByLabelText(text.reasoningIntervalLabel)).toBeDefined();
  expect(screen.getByLabelText(SETTINGS_PAGE_TEXT.diagnostics.toggleLabel)).toBeDefined();
  expect(screen.getByRole('button', { name: SETTINGS_PAGE_TEXT.diagnostics.exportButtonLabel })).toBeDefined();
});

it('正式样式限定四分组，Story 无平行样式或包装，不隐藏字段', () => {
  const path = 'src/renderer/globals.css';
  const css = existsSync(path) ? readFileSync(path, 'utf8') : '';
  expect(css).toContain('/* 中文：通用与高级四分组的正式紧凑布局');
  expect(css).toContain('input[type="range"]');
  expect(css).toContain('max-width: 320px');
  expect(css).not.toContain('.settings-utility-preview');
  expect(existsSync('src/renderer/features/settings/ui/SettingsPage/__storybooks__/SettingsUtilityRowsPreview.css')).toBe(false);
  const story = readFileSync('src/renderer/features/settings/ui/SettingsPage/__storybooks__/SettingsUtilityRowsPreview.stories.tsx', 'utf8');
  expect(story).not.toContain('settings-utility-preview');
  expect(story).not.toContain('SettingsUtilityRowsPreview.css');
});

it('节流预设四周保留安全空间，首项选中与焦点描边不贴裁切边界', () => {
  const css = readFileSync(
    'src/renderer/globals.css',
    'utf8'
  );
  const presetGroup = css.match(/\[data-settings-section-frame="stream"\] \.grid-cols-3\s*\{([^}]+)\}/)?.[1];
  expect(presetGroup).toContain('padding: 4px');
  expect(presetGroup).not.toContain('padding: 4px 0');
});

it('四分组通过卡片外间距分隔，不恢复旧分割线内留白', () => {
  const css = readFileSync('src/renderer/globals.css', 'utf8');
  const layout = css.split('/* 中文：通用与高级四分组的正式紧凑布局')[1].split('}')[0];
  expect(layout).toContain('.settings-section-frame:is(');
  expect(layout).toContain('margin-bottom: 32px');
  expect(layout).toContain('padding-bottom: 0');
  expect(layout).toContain('border-bottom: 0');
});

it('正文与思考间隔和预设沿原动作更新，关闭后隐藏专用控件', () => {
  show({ initialSectionId: 'diagnostics' });
  const text = SETTINGS_PAGE_TEXT.advanced.streamThrottle;
  const content = screen.getByLabelText(text.contentIntervalLabel);
  const reasoning = screen.getByLabelText(text.reasoningIntervalLabel);
  fireEvent.change(content, { target: { value: '65' } });
  fireEvent.change(reasoning, { target: { value: '80' } });
  expect(useSettingsStore.getState().streamThrottleSettings.contentBaseInterval).toBe(65);
  expect(useSettingsStore.getState().streamThrottleSettings.reasoningBaseInterval).toBe(80);
  fireEvent.click(screen.getByRole('button', { name: text.presets.performance }));
  expect((content as HTMLInputElement).value).toBe('30');
  fireEvent.click(screen.getByLabelText(text.enabledLabel));
  expect(screen.queryByLabelText(text.contentIntervalLabel)).toBeNull();
  expect(screen.queryByRole('button', { name: text.presets.performance })).toBeNull();
  expect(screen.getByRole('button', { name: SETTINGS_PAGE_TEXT.diagnostics.exportButtonLabel })).toBeDefined();
});
