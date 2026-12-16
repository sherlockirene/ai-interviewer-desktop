// @vitest-environment jsdom
// 中文：隔离预览必须复用正式操作，不把美化变成静态假卡片。
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, expect, it } from 'vitest';
import i18n from 'i18n';
import { readFileSync } from 'node:fs';
import { CapabilityFeedbackPreview } from '../__storybooks__/CapabilityFeedbackPreview';

afterEach(cleanup);
it('初始通知状态也能在历史中查看，不只显示浮动样式', () => {
  render(<CapabilityFeedbackPreview initialLevel="error" />);
  fireEvent.click(screen.getByRole('button', { name: /打开通知/ }));
  expect(screen.getByRole('heading', { name: '错误通知' })).toBeTruthy();
});
it('正式样式承担对齐及通知分层，Story 不再覆盖业务组件', () => {
  const css = readFileSync('src/renderer/globals.css', 'utf8');
  const preview = readFileSync('src/renderer/features/settings/ui/SettingsPage/sections/provider/ui/cards/__storybooks__/capabilityFeedbackPreview.css', 'utf8');
  expect(readFileSync('src/renderer/features/settings/ui/SettingsPage/sections/provider/ui/cards/capability/capabilityCards.css', 'utf8')).toContain('.capability-card__footer');
  expect(css).toContain('.notification-actions');
  expect(preview).not.toContain('notification-inbox-panel');
  expect(preview).not.toContain('data-health-error');
});
beforeAll(async () => { await i18n.changeLanguage('zh-CN'); });

it('异常卡片保留选择，重新验证仅更新预览状态', () => {
  const { container } = render(<CapabilityFeedbackPreview />);
  const card = container.querySelector('[data-embedding-provider-id="ollama"]');
  expect(card?.getAttribute('data-selected')).toBe('true');
  expect(card?.getAttribute('data-health-error')).toBe('true');
  fireEvent.click(within(card as HTMLElement).getByRole('button', { name: /重新验证|Revalidate/ }));
  expect(card?.getAttribute('data-health-error')).toBe('false');
  expect(card?.getAttribute('data-selected')).toBe('true');
});

it('选择另一张真实卡片会更新已选择标识，不删除模型及凭据入口', () => {
  const { container } = render(<CapabilityFeedbackPreview />);
  fireEvent.click(container.querySelector('[data-embedding-provider-id="aliyun"]')!);
  expect(container.querySelector('[data-embedding-provider-id="aliyun"]')?.getAttribute('data-selected')).toBe('true');
  expect(screen.getAllByTestId('byok-credential-edit')).toHaveLength(2);
  expect(container.querySelectorAll('article.capability-card')).toHaveLength(2);
});

it('通知关闭与历史阅读是不同操作，长说明完整可读', () => {
  render(<CapabilityFeedbackPreview />);
  fireEvent.click(screen.getByRole('button', { name: '警告通知' }));
  expect(screen.getByTestId('notification-banner')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /打开通知/ }));
  expect(screen.getByRole('dialog', { name: '通知' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '全部已读' }));
  expect(screen.getByTestId('notification-banner')).toBeTruthy();
});
