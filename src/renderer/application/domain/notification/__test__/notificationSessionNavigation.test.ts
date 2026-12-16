// 中文：关联会话不可用时保留当前页面并反馈，避免静默跳转。
import { expect, it, vi } from 'vitest';
import * as navigation from '../core/notificationSessionNavigation';

it('用户已选择其他会话时不能把残留的目标对象当成跳转成功', async () => {
  const selectSession = vi.fn().mockResolvedValue(undefined);
  const result = await navigation.openNotificationSession('target', { selectSession, getViewState: () => ({ selectedSession: { id: 'target' }, selectedSessionId: 'other' }), onUnavailable: vi.fn() });
  expect(result).toBe(false);
});

it('目标加载失败但旧会话对象残留时恢复原会话标识', async () => {
  let selectedId = 'previous';
  const selectSession = vi.fn(async (id: string) => { selectedId = id; });
  const result = await navigation.openNotificationSession('missing', { selectSession, getViewState: () => ({ selectedSession: { id: 'previous' }, selectedSessionId: selectedId }), onUnavailable: vi.fn() });
  expect(result).toBe(false);
  expect(selectedId).toBe('previous');
});

it('加载期间用户切换到其他会话时不覆盖新的选择', async () => {
  let selected = { id: 'previous' };
  const selectSession = vi.fn(async () => { selected = { id: 'other' }; });
  const result = await navigation.openNotificationSession('missing', { selectSession, getViewState: () => ({ selectedSession: selected }), onUnavailable: vi.fn() });
  expect(result).toBe(false);
  expect(selected.id).toBe('other');
  expect(selectSession).toHaveBeenCalledTimes(1);
});

it('目标会话不可用时恢复原来打开的会话', async () => {
  let selected: { id: string } | null = { id: 'previous' };
  const selectSession = vi.fn(async (id: string) => { selected = id === 'previous' ? { id } : null; });
  const result = await navigation.openNotificationSession('missing', { selectSession, getViewState: () => ({ selectedSession: selected }), onUnavailable: vi.fn() });
  expect(result).toBe(false);
  expect(selected).toEqual({ id: 'previous' });
});

it('会话不存在时反馈失败且不执行后续导航', async () => {
  expect(typeof navigation.openNotificationSession).toBe('function');
  const selectSession = vi.fn().mockResolvedValue(undefined);
  const onUnavailable = vi.fn();
  const result = await navigation.openNotificationSession('missing', { selectSession, getViewState: () => ({ selectedSession: null }), onUnavailable });
  expect(result).toBe(false);
  expect(onUnavailable).toHaveBeenCalled();
});
