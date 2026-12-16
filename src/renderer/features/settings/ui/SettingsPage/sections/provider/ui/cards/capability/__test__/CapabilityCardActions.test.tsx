// @vitest-environment jsdom
/** 中文：正式卡片保持 Promise、重复操作保护和目标切换后的迟到隔离。 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { CapabilityCard } from '../CapabilityCard';
import type { CapabilityCardCopy, CapabilityCardView } from '../capabilityCardTypes';

const copy: CapabilityCardCopy = { select: '选择', selected: '已选择', source: '来源', more: '更多操作', modelPlaceholder: '选择模型', searchPlaceholder: '搜索模型', noResults: '没有模型', details: '查看原因', actionFailed: '操作失败', pending: '正在处理' };
const view = (id = 'provider:profile-a:key-a'): CapabilityCardView => ({ id, domain: 'ai', title: '自有服务', sourceOptions: [{ value: 'byok', label: 'BYOK' }], selection: { selected: true, visible: true }, fields: [], access: { kind: 'byok' }, menuActions: [{ id: 'delete-current', label: '删除当前凭据', variant: 'quiet', failureMessage: '删除失败' }] });
const deferred = () => {
  let resolve = () => {}; let reject = (_error: Error) => {};
  const promise = new Promise<void>((done, fail) => { resolve = done; reject = fail; });
  // 中文：红灯阶段旧组件尚未消费 Promise，仍避免测试产生无关未处理拒绝。
  void promise.catch(() => undefined);
  return { promise, resolve, reject };
};
afterEach(cleanup);

it('等待异步删除完成，禁止重复提交，并在成功后解除等待', async () => {
  const gate = deferred(); const onIntent = vi.fn(() => gate.promise);
  render(<CapabilityCard view={view()} copy={copy} onIntent={onIntent} />);
  fireEvent.click(screen.getByRole('button', { name: copy.more }));
  fireEvent.click(screen.getByRole('menuitem', { name: '删除当前凭据' }));
  fireEvent.click(screen.getByRole('button', { name: copy.more }));
  const pending = screen.getByRole('menuitem', { name: '删除当前凭据' }) as HTMLButtonElement;
  try {
    expect(pending.disabled).toBe(true);
    expect(pending.getAttribute('aria-busy')).toBe('true');
    fireEvent.click(pending); expect(onIntent).toHaveBeenCalledTimes(1);
  } finally { await act(async () => gate.resolve()); }
  await waitFor(() => expect((screen.getByRole('menuitem', { name: '删除当前凭据' }) as HTMLButtonElement).disabled).toBe(false));
});

it('异步失败保留选择并显示对应动作失败信息', async () => {
  const gate = deferred();
  render(<CapabilityCard view={view()} copy={copy} onIntent={() => gate.promise} />);
  fireEvent.click(screen.getByRole('button', { name: copy.more }));
  fireEvent.click(screen.getByRole('menuitem', { name: '删除当前凭据' }));
  await act(async () => gate.reject(new Error('storage_failed')));
  expect((await screen.findByRole('alert')).textContent).toContain('删除失败');
  expect(screen.getByRole('article').getAttribute('data-selected')).toBe('true');
});

it('切换凭据后旧请求失败不污染新卡片，新操作保留精确身份', async () => {
  const gate = deferred(); const nextIntent = vi.fn();
  const { rerender } = render(<CapabilityCard view={view()} copy={copy} onIntent={() => gate.promise} />);
  fireEvent.click(screen.getByRole('button', { name: copy.more }));
  fireEvent.click(screen.getByRole('menuitem', { name: '删除当前凭据' }));
  rerender(<CapabilityCard view={view('provider:profile-b:key-b')} copy={copy} onIntent={nextIntent} />);
  await act(async () => gate.reject(new Error('late_failure')));
  expect(screen.queryByRole('alert')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: copy.more }));
  fireEvent.click(screen.getByRole('menuitem', { name: '删除当前凭据' }));
  expect(nextIntent).toHaveBeenCalledWith({ cardId: 'provider:profile-b:key-b', type: 'action', actionId: 'delete-current' });
});
