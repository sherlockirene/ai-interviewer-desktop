// @vitest-environment jsdom
// 中文：通知历史组件的受控交互测试，不连接实际账户或通知中心。
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NotificationInbox } from '../NotificationInbox';
import type { NotificationInboxProps } from '../notificationInboxTypes';

const props = (): NotificationInboxProps => ({
  items: [{
    id: 'catalog', level: 'warning', title: '模型列表暂时无法刷新',
    message: '已保留原有选择，请检查本地服务地址。',
    timeLabel: '刚刚', contextLabel: 'Ollama / Embedding / BYOK',
    read: false, occurrences: 3,
    action: { id: 'open_settings', label: '检查设置' },
  }, {
    id: 'saved', level: 'success', title: '凭据已保存',
    message: '服务已验证。', timeLabel: '10:20', read: true,
    occurrences: 1,
  }],
  text: {
    title: '通知', open: '打开通知', close: '关闭通知', all: '全部',
    unread: '未读', markAllRead: '全部已读', markRead: '标记已读',
    clear: '清空记录', confirmClear: '确认清空', cancel: '取消',
    clearHint: '清空不会改变设置或解决服务问题。',
    emptyTitle: '暂无通知', emptyDescription: '后续提醒会显示在这里。',
    readTitle: '没有未读通知', readDescription: '可在全部中查看记录。',
    retention: '仅保留本次运行最近 100 条',
    export: '导出记录', exportText: '文本', exportJson: 'JSON',
    unreadCount: count => `${count} 条未读`,
    repeated: count => `已提醒 ${count} 次`,
  },
  onMarkRead: vi.fn(), onMarkAllRead: vi.fn(), onClear: vi.fn(),
  onAction: vi.fn(),
});

afterEach(cleanup);
describe('NotificationInbox', () => {
  it('按日期显示通知分组', () => {
    const input = props();
    input.items = [{ ...input.items[0], dateGroup: '今天' }, { ...input.items[1], dateGroup: '昨天' }];
    render(<NotificationInbox {...input} initialOpen />);
    expect(screen.getByText('今天')).toBeTruthy();
    expect(screen.getByText('昨天')).toBeTruthy();
  });
  it('可以选择导出文本或 JSON 历史记录', () => {
    const input = props();
    const onExport = vi.fn();
    render(<NotificationInbox {...input} onExport={onExport} initialOpen />);
    fireEvent.click(screen.getByRole('button', { name: '导出记录' }));
    fireEvent.click(screen.getByRole('button', { name: 'JSON' }));
    expect(onExport).toHaveBeenCalledWith('json');
  });
  it('按 Escape 先关闭导出菜单，再关闭通知面板', () => {
    const input = props();
    render(<NotificationInbox {...input} onExport={vi.fn()} initialOpen />);
    fireEvent.click(screen.getByRole('button', { name: '导出记录' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('button', { name: 'JSON' })).toBeNull();
    expect(screen.getByRole('dialog', { name: '通知' })).toBeTruthy();
  });
  it('preserves safe secondary navigation actions', () => {
    const input = props();
    input.items = [{ ...input.items[0], secondaryAction: { id: 'contact_support', label: '联系支持' } }];
    render(<NotificationInbox {...input} initialOpen />);
    fireEvent.click(screen.getByRole('button', { name: '联系支持' }));
    expect(input.onAction).toHaveBeenCalledWith('catalog', { id: 'contact_support', label: '联系支持' });
  });
  it('supports arrow keys between filter tabs', () => {
    render(<NotificationInbox {...props()} initialOpen />);
    const all = screen.getByRole('tab', { name: '全部' });
    all.focus();
    fireEvent.keyDown(all, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: '未读' }));
    expect(screen.queryByText('凭据已保存')).toBeNull();
  });
  it('closes on outside pointer without deleting history', () => {
    const input = props();
    render(<NotificationInbox {...input} initialOpen />);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(input.onClear).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /打开通知/ }));
    expect(screen.getByText('凭据已保存')).toBeTruthy();
  });
  it('opens from bell without marking messages read implicitly', () => {
    const input = props();
    render(<NotificationInbox {...input} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /打开通知/ }));
    expect(screen.getByRole('dialog', { name: '通知' })).toBeTruthy();
    expect(screen.getByText('1 条未读')).toBeTruthy();
    expect(input.onMarkAllRead).not.toHaveBeenCalled();
  });
  it('filters unread without hiding or deleting data in parent', () => {
    render(<NotificationInbox {...props()} initialOpen />);
    fireEvent.click(screen.getByRole('tab', { name: '未读' }));
    expect(screen.queryByText('凭据已保存')).toBeNull();
    expect(screen.getByText('已提醒 3 次')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: '全部' }));
    expect(screen.getByText('凭据已保存')).toBeTruthy();
  });
  it('dispatches original action and explicit read to parent', () => {
    const input = props();
    render(<NotificationInbox {...input} initialOpen />);
    fireEvent.click(screen.getByRole('button', { name: '检查设置' }));
    expect(input.onAction).toHaveBeenCalledWith('catalog', input.items[0].action);
    fireEvent.click(screen.getByRole('button', { name: '标记已读' }));
    expect(input.onMarkRead).toHaveBeenCalledWith('catalog');
  });
  it('requires confirmation before clearing records', () => {
    const input = props();
    render(<NotificationInbox {...input} initialOpen />);
    fireEvent.click(screen.getByRole('button', { name: '清空记录' }));
    expect(input.onClear).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '取消' }));
    expect(screen.queryByRole('button', { name: '确认清空' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '清空记录' }));
    fireEvent.click(screen.getByRole('button', { name: '确认清空' }));
    expect(input.onClear).toHaveBeenCalledOnce();
  });
  it('closes with Escape and returns focus to bell', () => {
    render(<NotificationInbox {...props()} initialOpen />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /打开通知/ }));
  });
  it('shows empty state and disables history actions', () => {
    render(<NotificationInbox {...props()} items={[]} initialOpen />);
    expect(screen.getByText('暂无通知')).toBeTruthy();
    expect(screen.getByRole('button', { name: '清空记录' }).hasAttribute('disabled')).toBe(true);
  });
});
