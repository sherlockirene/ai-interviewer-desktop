// @vitest-environment jsdom
// 中文：紧凑预览的数字控件、展开和状态保留不触碰正式配置。
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { existsSync, readFileSync } from 'node:fs';
import { afterEach, expect, it } from 'vitest';
import { SettingsWorkspacePreview } from '../__storybooks__/SettingsWorkspacePreview';

afterEach(cleanup);

it('启用色和焦点仅作用于开关轨道，不误染检索文字', () => {
  const css = readFileSync('src/renderer/globals.css', 'utf8');
  expect(css).not.toContain('input[type="checkbox"]:checked + span {');
  expect(css).not.toContain('input[type="checkbox"]:focus-visible + span {');
  expect(css).toContain('input[type="checkbox"].sr-only:checked + span');
  expect(css).toContain('input[type="checkbox"].sr-only:focus-visible + span');
});

it('正式预览按完整分组纵向排列，仅短控件限制宽度', () => {
  const path = 'src/renderer/globals.css';
  const css = existsSync(path) ? readFileSync(path, 'utf8') : '';
  expect(css).toContain('max-width: none');
  expect(css).toContain('[data-settings-section-frame="behavior"]');
  expect(css).toContain('grid-template-columns: minmax(0, 1fr)');
  expect(css).toContain('width: 96px');
});

it('记忆常用数量直接显示为步进器，修改后跨页面保留', () => {
  render(<SettingsWorkspacePreview initialCategory="memory" />);
  const count = screen.getByRole('spinbutton', { name: '近期对话轮数' }) as HTMLInputElement;
  expect(count.value).toBe('3');
  fireEvent.click(screen.getByRole('button', { name: '增加近期对话轮数' }));
  expect(count.value).toBe('4');
  fireEvent.click(screen.getByRole('button', { name: '语音与采集' }));
  fireEvent.click(screen.getByRole('button', { name: '面试与记忆' }));
  expect((screen.getByRole('spinbutton', { name: '近期对话轮数' }) as HTMLInputElement).value).toBe('4');
});

it('数字控件在下限停止递减，不接受小数', () => {
  render(<SettingsWorkspacePreview initialCategory="memory" />);
  const count = screen.getByRole('spinbutton', { name: '近期对话轮数' }) as HTMLInputElement;
  fireEvent.change(count, { target: { value: '1' } });
  expect((screen.getByRole('button', { name: '减少近期对话轮数' }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.focus(count);
  fireEvent.change(count, { target: { value: '1.5' } });
  fireEvent.blur(count);
  expect(count.value).toBe('1');
});

it('语音短数字使用紧凑步进器，专业设置仍按需展开', () => {
  render(<SettingsWorkspacePreview initialCategory="voice" />);
  expect(screen.getByRole('spinbutton', { name: '最少识别字符' })).toBeDefined();
  expect(screen.queryByLabelText('一句话音频窗口')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /精细音频参数/ }));
  expect(screen.getByLabelText('一句话音频窗口')).toBeDefined();
});
