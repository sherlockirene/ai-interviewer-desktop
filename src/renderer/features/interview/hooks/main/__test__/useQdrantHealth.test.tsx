// @vitest-environment jsdom
// 中文：禁用长期记忆后忽略迟到的健康检查结果。
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useQdrantHealth } from '../useQdrantHealth';

afterEach(() => vi.unstubAllGlobals());

it('在启用时检查服务，禁用后不接受迟到结果', async () => {
  let finish: (response: { ok: boolean }) => void = () => {};
  vi.stubGlobal('fetch', vi.fn(() => new Promise(resolve => { finish = resolve; })));
  const hook = renderHook(({ enabled }) => useQdrantHealth(enabled), { initialProps: { enabled: true } });
  expect(fetch).toHaveBeenCalledOnce();
  hook.rerender({ enabled: false });
  await act(async () => finish({ ok: true }));
  await waitFor(() => expect(hook.result.current).toBe('unknown'));
  hook.unmount();
});
