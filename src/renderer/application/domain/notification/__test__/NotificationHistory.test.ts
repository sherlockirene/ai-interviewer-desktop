// 中文：历史由同一通知中心维护，浮动消失与历史删除分开。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NotificationCenter } from '../core/NotificationCenter';

afterEach(() => vi.useRealTimers());
describe('通知历史', () => {
  it('恢复旧版 Ollama 连接错误时补齐翻译键', () => {
    const entries = new Map<string, string>();
    const storage = { getItem: (key: string) => entries.get(key) ?? null, setItem: (key: string, value: string) => { entries.set(key, value); } };
    const center = new NotificationCenter(storage);
    center.notify({ level: 'warning', code: 'provider_not_configured', reason: 'ollama_connection_refused', message: 'Cannot connect', action: { id: 'open_settings', label: 'Open Settings' } });
    const restored = new NotificationCenter(storage);
    expect(restored.getState().history[0]).toMatchObject({ messageTranslation: { key: 'ai.ollamaConnectionRefused' }, action: { labelTranslation: { key: 'actions.openSettings' } } });
  });
  it('重启后恢复记录及已读状态，后续通知不会复用旧记录标识', () => {
    const entries = new Map<string, string>();
    const storage = {
      getItem: (key: string) => entries.get(key) ?? null,
      setItem: (key: string, value: string) => { entries.set(key, value); },
    };
    const first = new NotificationCenter(storage);
    const message = first.notify({ level: 'error', code: 'first', message: '操作失败' });
    first.markRead(message.id);
    const restored = new NotificationCenter(storage);
    expect(restored.getState().history).toMatchObject([{ id: message.id, read: true }]);
    const next = restored.notify({ level: 'info', code: 'second', message: '已完成', ttlMs: null });
    expect(next.id).not.toBe(message.id);
    expect(restored.getState().messages).toHaveLength(1);
  });
  it('读取快照不能修改历史中的设置导航目标', () => {
    const center = new NotificationCenter();
    center.notify({ level: 'warning', code: 'target', message: '设置提醒', action: { id: 'open_settings', label: '设置', settingsTarget: { section: 'provider', domain: 'embedding', providerId: 'ollama' } } });
    const snapshot = center.getState();
    if (snapshot.history[0].action) snapshot.history[0].action.settingsTarget = { section: 'account' };
    expect(center.getState().history[0].action?.settingsTarget).toEqual({ section: 'provider', domain: 'embedding', providerId: 'ollama' });
  });
  it('历史保留重新打开本地模型选择器的安全动作', () => {
    const center = new NotificationCenter();
    center.notify({
      level: 'info',
      code: 'local_models_first_run',
      message: '本地模型可免费下载并离线运行。',
      action: { id: 'open_local_models', label: '查看可选功能' },
    });

    expect(center.getState().history[0]?.action).toEqual({
      id: 'open_local_models',
      label: '查看可选功能',
      labelTranslation: undefined,
      settingsTarget: undefined,
    });
  });
  it('关闭提示仍保留未读记录', () => {
    const center = new NotificationCenter();
    const message = center.notify({ level: 'info', code: 'saved', message: '已保存', ttlMs: null });
    center.dismiss(message.id);
    expect(center.getState().messages).toHaveLength(0);
    expect(center.getState().history[0]).toMatchObject({ id: message.id, read: false, occurrences: 1 });
  });
  it('后台记录检索降级历史但不创建活动通知', () => {
    const center = new NotificationCenter();
    center.recordHistory({
      level: 'warning',
      code: 'memory_search_degraded',
      message: '本次回答未使用长期记忆。',
      messageTranslation: { key: 'aiNotifications.memorySearchDegraded' },
      dedupeKey: 'ai:memory_search_degraded',
    });
    center.recordHistory({
      level: 'warning',
      code: 'memory_search_degraded',
      message: '本次回答未使用长期记忆。',
      messageTranslation: { key: 'aiNotifications.memorySearchDegraded' },
      dedupeKey: 'ai:memory_search_degraded',
    });

    expect(center.getState().messages).toEqual([]);
    expect(center.getState().history).toMatchObject([
      {
        code: 'memory_search_degraded',
        read: false,
        occurrences: 2,
      },
    ]);
  });
  it('显式已读和清空历史不清除活动提示', () => {
    const center = new NotificationCenter();
    const message = center.notify({ level: 'error', code: 'error', message: '配置错误' });
    center.markRead(message.id);
    expect(center.getState().history[0].read).toBe(true);
    center.clearHistory();
    expect(center.getState().history).toEqual([]);
    expect(center.getState().messages).toHaveLength(1);
  });
  it('同一问题再次发生合并历史并重新未读', () => {
    const center = new NotificationCenter();
    const first = center.notify({ level: 'error', code: 'same', message: '首次' });
    center.markAllRead();
    center.dismiss(first.id);
    const next = center.notify({ level: 'error', code: 'same', message: '再次' });
    expect(next.id).toBe(first.id);
    expect(center.getState().history).toHaveLength(1);
    expect(center.getState().history[0]).toMatchObject({ message: '再次', read: false, occurrences: 2 });
  });
  it('最多保留最新一百条记录', () => {
    const center = new NotificationCenter();
    for (let i = 0; i < 105; i++) center.notify({ level: 'success', code: String(i), message: '安全提示', ttlMs: null });
    expect(center.getState().history).toHaveLength(100);
    expect(center.getState().history[0].code).toBe('104');
    expect(center.getState().history.at(-1)?.code).toBe('5');
  });
  it('历史不保留请求正文和可执行重试动作', () => {
    const center = new NotificationCenter();
    center.notify({ level: 'error', code: 'failed', message: '安全提示', action: { id: 'retry', label: '重试' }, retryContext: { kind: 'ai_request', question: '敏感请求正文' } });
    const history = center.getState().history[0];
    expect(history).not.toHaveProperty('retryContext');
    expect(history.action).toBeUndefined();
    expect(JSON.stringify(history)).not.toContain('敏感请求正文');
  });
});
