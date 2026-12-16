// @vitest-environment jsdom
// 中文：标题区样式不能隐藏正式通知的正文或修改其浮层标题布局。
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { NotificationHistoryControl } from 'renderer/features/interview/ui/NotificationHistoryControl';
import { SettingsPageHeader } from '../sections/common/ui/SettingsPageHeader';

afterEach(cleanup);
it('scopes page header styles without hiding notification text', () => {
  const globalCss = readFileSync(resolve(process.cwd(), 'src/renderer/globals.css'), 'utf8');
  // 中文：JSDOM 对全局 CSS 隔离的计算不等同 Chromium，同时锁住选择器作用域。
  expect(/\.settings-workspace-header\s+p\s*\{/.test(globalCss)).toBe(false);
  expect(/\.settings-workspace-header\s+header\s*\{/.test(globalCss)).toBe(false);
  const style = document.createElement('style');
  style.textContent = globalCss.split('\n').filter(line => line.startsWith('.settings-workspace-header')).join('\n');
  document.head.append(style);
  try {
    render(<MemoryRouter><div className="settings-workspace-header"><SettingsPageHeader title="设置" description="标题说明" trailingControl={<NotificationHistoryControl history={[{ id: 'n', level: 'info', code: 'notice', message: '完整通知正文', createdAt: 1, dedupeKey: 'n', read: false, occurrences: 1 }]} markRead={vi.fn()} markAllRead={vi.fn()} clearHistory={vi.fn()} onAction={vi.fn()} />} /></div></MemoryRouter>);
    // 中文：先展开正式入口；读取计算样式，不能只断言 DOM 中存在文字。
    fireEvent.click(screen.getByRole('button', { name: /打开通知|Open notifications/ }));
    expect(getComputedStyle(screen.getByText('完整通知正文')).display).not.toBe('none');
  } finally { style.remove(); }
});
