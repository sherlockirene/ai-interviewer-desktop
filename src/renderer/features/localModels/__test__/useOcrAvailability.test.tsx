// @vitest-environment jsdom
// 验证资源快照变化驱动统一的 OCR 可用状态。
import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

const fixture = vi.hoisted(() => ({
  state: { prompted: true, models: [] as unknown[] },
  route: null as object | null,
  listener: undefined as (() => void) | undefined,
}));
vi.mock('renderer/application/runtime/bootstrap/localModelsRuntime', () => ({
  getLocalModelsRuntime: () => ({ getState: () => fixture.state, subscribe: (listener: () => void) => { fixture.listener = listener; return () => { fixture.listener = undefined; }; } }),
}));
vi.mock('renderer/application/runtime/factories/ocrCapabilityRoute', () => ({ getSelectedOcrCapabilityRoute: () => fixture.route }));
import { useOcrAvailability } from '../useOcrAvailability';

it('资源加载、服务缺失和部署完成后使用同一状态变化', () => {
  fixture.state = { prompted: true, models: [] };
  fixture.route = null;
  const hook = renderHook(() => useOcrAvailability());
  expect(hook.result.current).toBe('checking');
  act(() => { fixture.state = { prompted: true, models: [{}] }; fixture.listener?.(); });
  expect(hook.result.current).toBe('unavailable');
  act(() => { fixture.route = {}; fixture.state = { prompted: true, models: [{}] }; fixture.listener?.(); });
  expect(hook.result.current).toBe('available');
});
