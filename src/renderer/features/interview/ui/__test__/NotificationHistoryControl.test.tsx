// @vitest-environment jsdom
// 中文：正式入口只显示通知中心的历史，动作交给现有分发器。
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { act } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import i18n from 'i18n';
import { NotificationCenter } from 'renderer/application/domain/notification/core/NotificationCenter';
import { NotificationHistoryControl } from '../NotificationHistoryControl';

it('导出完整历史，失败时给出提示', async () => {
  await i18n.changeLanguage('zh-CN');
  const center = new NotificationCenter();
  center.notify({ level: 'error', code: 'failed', message: '请求失败' });
  const save = vi.fn().mockResolvedValue('failed');
  Object.defineProperty(window, 'App', { configurable: true, value: { notificationExport: { save } } });
  render(<NotificationHistoryControl history={center.getState().history} markRead={vi.fn()} markAllRead={vi.fn()} clearHistory={vi.fn()} onAction={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /打开通知/ }));
  fireEvent.click(screen.getByRole('button', { name: '导出记录' }));
  fireEvent.click(screen.getByRole('button', { name: 'JSON' }));
  expect(await screen.findByText('导出失败，请重试。')).toBeTruthy();
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ format: 'json' }));
});

afterEach(cleanup);
it('正式历史按本地日历日期分组', async () => {
  await i18n.changeLanguage('zh-CN');
  const center = new NotificationCenter();
  center.notify({ level: 'error', code: 'today', message: '今天的通知' });
  render(<NotificationHistoryControl history={center.getState().history} markRead={vi.fn()} markAllRead={vi.fn()} clearHistory={vi.fn()} onAction={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /打开通知/ }));
  expect(screen.getByText('今天')).toBeTruthy();
});
it('shows localized dismissed history and sends only its navigation action', async () => {
  await i18n.changeLanguage('zh-CN');
  const center = new NotificationCenter();
  const message = center.notify({ level: 'warning', code: 'provider_not_configured', message: '请检查服务地址。', action: { id: 'open_settings', label: '检查设置', settingsTarget: { section: 'provider', domain: 'embedding', providerId: 'ollama' } } });
  center.dismiss(message.id);
  const onAction = vi.fn();
  render(<NotificationHistoryControl history={center.getState().history} markRead={vi.fn()} markAllRead={vi.fn()} clearHistory={vi.fn()} onAction={onAction} />);
  fireEvent.click(screen.getByRole('button', { name: /打开通知/ }));
  expect(screen.getByText('请检查服务地址。')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '检查设置' }));
  expect(onAction).toHaveBeenCalledWith({ messageId: message.id, actionId: 'open_settings' });
});

it('历史通知按当前语言渲染，包含能力说明和设置动作', async () => {
  const previousLanguage = i18n.language;
  await i18n.changeLanguage('zh-CN');
  const center = new NotificationCenter();
  const notificationInput = Object.assign(
    {
      level: 'error' as const,
      code: 'provider_not_configured',
      message: 'Ollama Embedding configuration is unavailable.',
      action: Object.assign(
        { id: 'open_settings' as const, label: 'Open Settings' },
        { labelTranslation: { key: 'actions.openSettings' } }
      ),
      ttlMs: null,
    },
    {
      /** 中文：历史快照保留稳定翻译键和安全插值值，方便切换语言后重绘。 */
      messageTranslation: {
        key: 'ai.capabilityByokUnavailable',
        params: {
          provider: 'Ollama',
          capability: { key: 'ai.capabilityLabels.embedding' },
        },
      },
    }
  );
  const message = center.notify(notificationInput);
  center.dismiss(message.id);

  render(
    <NotificationHistoryControl
      history={center.getState().history}
      markRead={vi.fn()}
      markAllRead={vi.fn()}
      clearHistory={vi.fn()}
      onAction={vi.fn()}
    />
  );
  fireEvent.click(screen.getByRole('button', { name: /打开通知/ }));
  expect(screen.getByText(/Ollama的向量模型（Embedding）配置不可用/)).toBeTruthy();
  expect(screen.getByRole('button', { name: '打开设置' })).toBeTruthy();

  await act(async () => {
    await i18n.changeLanguage('en');
  });
  expect(screen.getByText(/Ollama Embedding configuration is unavailable/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Open Settings' })).toBeTruthy();
  await act(async () => {
    await i18n.changeLanguage(previousLanguage);
  });
});
