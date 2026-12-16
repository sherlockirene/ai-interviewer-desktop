// @vitest-environment jsdom
// 中文：真实通知中心接到设置页入口，导航只读原记录，清空不改活动消息。
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { NotificationCenter } from 'renderer/application/domain/notification/core/NotificationCenter';
import i18n from 'i18n';

let center: NotificationCenter;
let runtime: { center: NotificationCenter };
const replay = vi.hoisted(() => ({ selectSession: vi.fn().mockResolvedValue(undefined), getViewState: vi.fn(() => ({ selectedSession: { id: 'session-1' } })) }));
vi.mock('renderer/application/runtime/bootstrap/interviewReplayRuntime', () => ({ getInterviewReplayRuntime: () => ({ service: replay }) }));
vi.mock('renderer/application/runtime/bootstrap/notificationRuntime', () => ({
  getNotificationRuntime: () => runtime,
}));
import { SettingsNotificationControl } from '../ui/SettingsNotificationControl';
function LocationPreview() {
  const location = useLocation();
  return <output data-testid="location">{JSON.stringify(location.state)}</output>;
}
it('从设置页的历史记录打开关联会话', async () => {
  await i18n.changeLanguage('zh-CN');
  center = new NotificationCenter(); runtime = { center };
  const item = center.notify({ level: 'error', code: 'failed', message: '失败', action: { id: 'open_session', label: '前往处理', sessionId: 'session-1' } });
  center.dismiss(item.id);
  render(<MemoryRouter initialEntries={['/settings']}><SettingsNotificationControl /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: /打开通知/ }));
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: '前往处理' })); });
  expect(replay.selectSession).toHaveBeenCalledWith('session-1');
});
it('关联会话不存在时提示用户并留在设置页', async () => {
  await i18n.changeLanguage('zh-CN');
  center = new NotificationCenter(); runtime = { center };
  replay.getViewState.mockReturnValueOnce({ selectedSession: null } as never).mockReturnValueOnce({ selectedSession: null } as never).mockReturnValueOnce({ selectedSession: null } as never);
  const item = center.notify({ level: 'error', code: 'failed', message: '失败', action: { id: 'open_session', label: '前往处理', sessionId: 'session-1' } });
  center.dismiss(item.id);
  render(<MemoryRouter initialEntries={['/settings']}><SettingsNotificationControl /><LocationPreview /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: /打开通知/ }));
  fireEvent.click(screen.getByRole('button', { name: '前往处理' }));
  expect((await screen.findAllByText('关联会话不可用，可能已被删除。')).length).toBeGreaterThan(0);
  expect(center.getState().history.find(record => record.id === item.id)?.read).toBe(false);
});
it('活动通知跳转失败时仍保留原提示', async () => {
  await i18n.changeLanguage('zh-CN');
  center = new NotificationCenter(); runtime = { center };
  replay.getViewState.mockReturnValueOnce({ selectedSession: null } as never).mockReturnValueOnce({ selectedSession: null } as never).mockReturnValueOnce({ selectedSession: null } as never);
  const item = center.notify({ level: 'error', code: 'active-session', message: '任务失败', action: { id: 'open_session', label: '前往处理', sessionId: 'session-1' } });
  render(<MemoryRouter initialEntries={['/settings']}><SettingsNotificationControl /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: '前往处理' }));
  await screen.findAllByText('关联会话不可用，可能已被删除。');
  expect(center.getState().messages.some(message => message.id === item.id)).toBe(true);
});
afterEach(() => { cleanup(); center?.clear(); vi.restoreAllMocks(); vi.useRealTimers(); });
it('在设置页显示普通任务错误，并隐藏无法在此页执行的重试动作', async () => {
  await i18n.changeLanguage('zh-CN');
  center = new NotificationCenter();
  runtime = { center };
  center.notify({ level: 'error', code: 'task_failed', message: '回答生成失败', action: { id: 'retry', label: '重试' } });
  render(<MemoryRouter><SettingsNotificationControl /></MemoryRouter>);
  expect(screen.getByTestId('notification-banner-item').textContent).toContain('回答生成失败');
  expect(screen.getByTestId('notification-host').parentElement).toBe(document.body);
  expect(screen.queryByRole('button', { name: '重试' })).toBeNull();
  expect(center.getState().messages[0].action?.id).toBe('retry');
});
it('uses window foreground events to preserve remaining visible time', () => {
  vi.useFakeTimers();
  const focus = vi.spyOn(document, 'hasFocus').mockReturnValue(true);
  center = new NotificationCenter();
  runtime = { center };
  const message = center.notify({ level: 'success', code: 'timed', message: '已保存', ttlMs: 100 });
  render(<MemoryRouter><SettingsNotificationControl /></MemoryRouter>);
  center.setVisibleMessages([message.id]);
  act(() => vi.advanceTimersByTime(40));
  focus.mockReturnValue(false);
  fireEvent.blur(window);
  act(() => vi.advanceTimersByTime(1000));
  expect(center.getState().messages).toHaveLength(1);
  focus.mockReturnValue(true);
  fireEvent.focus(window);
  act(() => vi.advanceTimersByTime(61));
  expect(center.getState().messages).toHaveLength(0);
  expect(center.getState().history).toHaveLength(1);
});
it('reads shared history and routes to the saved capability from settings', async () => {
  await i18n.changeLanguage('zh-CN');
  center = new NotificationCenter();
  runtime = { center };
  const message = center.notify({ level: 'warning', code: 'test', message: '服务地址不可用', action: { id: 'open_settings', label: '检查设置', settingsTarget: { section: 'provider', domain: 'embedding', providerId: 'ollama' } } });
  center.dismiss(message.id);
  render(<MemoryRouter initialEntries={['/settings']}><SettingsNotificationControl /><LocationPreview /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: /打开通知/ }));
  fireEvent.click(screen.getByRole('button', { name: '检查设置' }));
  expect(screen.getByTestId('location').textContent).toContain('"domain":"embedding"');
  expect(center.getState().history[0].read).toBe(true);
  expect(center.getState().messages).toHaveLength(0);
});

it('shows active capability failures while the full-page settings route is open', async () => {
  await i18n.changeLanguage('zh-CN');
  center = new NotificationCenter();
  runtime = { center };
  const text =
    'Ollama的大语言模型（LLM）配置不可用，请在设置中检查已选模型或 BYOK 凭据。';
  center.notify({
    level: 'warning',
    code: 'provider_not_configured',
    message: text,
    action: {
      id: 'open_settings',
      label: '查看设置',
      settingsTarget: {
        section: 'provider',
        domain: 'ai',
        providerId: 'ollama',
      },
    },
    capabilityContext: {
      domain: 'ai',
      providerId: 'ollama',
      providerDisplayName: 'Ollama',
      source: 'byok',
    },
  });

  render(
    <MemoryRouter initialEntries={['/settings']}>
      <SettingsNotificationControl />
      <LocationPreview />
    </MemoryRouter>
  );

  expect(
    screen.getByTestId('notification-banner-item').textContent
  ).toContain(text);
  expect(center.getState().history[0]?.message).toBe(text);

  fireEvent.click(screen.getByRole('button', { name: '查看设置' }));

  expect(screen.getByTestId('location').textContent).toContain(
    '"providerId":"ollama"'
  );
  expect(center.getState().messages).toHaveLength(0);
});

it.each(['embedding', 'stt', 'ocr'] as const)(
  'also surfaces %s capability failures in the settings host', async domain => {
    await i18n.changeLanguage('zh-CN');
    center = new NotificationCenter();
    runtime = { center };
    const message = `${domain} 服务配置不可用`;
    center.notify({
      level: 'warning',
      code: 'provider_not_configured',
      message,
      action: {
        id: 'open_settings',
        label: '查看设置',
        settingsTarget: { section: 'provider', domain, providerId: 'test' },
      },
      capabilityContext: { domain, providerId: 'test', source: 'byok' },
    });

    render(
      <MemoryRouter initialEntries={['/settings']}>
        <SettingsNotificationControl />
      </MemoryRouter>
    );

    expect(
      screen.getByTestId('notification-banner-item').textContent
    ).toContain(message);
  }
);
