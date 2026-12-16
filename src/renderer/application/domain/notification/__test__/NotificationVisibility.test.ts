// 中文：仅实际可见、前台且无阅读交互的提示消耗展示时间。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationCenter } from '../core/NotificationCenter';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());
const notify = (center: NotificationCenter) => center.notify({ level: 'info', code: 'notice', message: '短提示', ttlMs: 100 });
describe('通知可见计时', () => {
  it('移出可见区域后丢弃旧交互暂停，重新显示时可以正常计时', () => {
    const center = new NotificationCenter();
    const message = notify(center);
    center.setVisibleMessages([message.id]);
    center.pauseAutoDismiss(message.id, 'hover');
    center.setVisibleMessages([]);
    center.setVisibleMessages([message.id]);
    vi.advanceTimersByTime(101);
    expect(center.getState().messages).toHaveLength(0);
  });
  it('排队期间不计时，真正展示后过期但保留历史', () => {
    const center = new NotificationCenter();
    const message = notify(center);
    vi.advanceTimersByTime(1000);
    expect(center.getState().messages).toHaveLength(1);
    center.setVisibleMessages([message.id]);
    vi.advanceTimersByTime(101);
    expect(center.getState().messages).toHaveLength(0);
    expect(center.getState().history).toHaveLength(1);
  });
  it('切后台和隐藏不消耗剩余时间', () => {
    const center = new NotificationCenter();
    const message = notify(center);
    center.setVisibleMessages([message.id]);
    vi.advanceTimersByTime(40);
    center.setForeground(false);
    vi.advanceTimersByTime(1000);
    center.setForeground(true);
    center.setVisibleMessages([]);
    vi.advanceTimersByTime(1000);
    center.setVisibleMessages([message.id]);
    vi.advanceTimersByTime(59);
    expect(center.getState().messages).toHaveLength(1);
    vi.advanceTimersByTime(2);
    expect(center.getState().messages).toHaveLength(0);
  });
  it('悬停和聚焦独立暂停，去重更新不打断阅读', () => {
    const center = new NotificationCenter();
    const message = notify(center);
    center.setVisibleMessages([message.id]);
    center.pauseAutoDismiss(message.id, 'hover');
    center.pauseAutoDismiss(message.id, 'focus');
    notify(center);
    center.resumeAutoDismiss(message.id, 'hover');
    vi.advanceTimersByTime(1000);
    expect(center.getState().messages).toHaveLength(1);
    center.resumeAutoDismiss(message.id, 'focus');
    vi.advanceTimersByTime(101);
    expect(center.getState().messages).toHaveLength(0);
  });
  it('带恢复操作的提示不会自动消失', () => {
    const center = new NotificationCenter();
    const message = center.notify({ level: 'info', code: 'retryable', message: '请检查设置', ttlMs: 3500, action: { id: 'open_settings', label: '设置' } });
    center.setVisibleMessages([message.id]);
    vi.advanceTimersByTime(60000);
    expect(center.getState().messages[0].ttlMs).toBeNull();
  });
});
