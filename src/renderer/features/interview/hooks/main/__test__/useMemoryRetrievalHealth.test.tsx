// @vitest-environment jsdom
// 中文：状态订阅及时反映真实检索结果。
import { act, renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { getMemoryHealthKey, memoryHealthTracker } from 'renderer/application/runtime/factories/longTermMemoryHealth';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { useMemoryRetrievalHealth } from '../useMemoryRetrievalHealth';

it('检索失败和恢复时更新状态', () => {
  const hook = renderHook(() => useMemoryRetrievalHealth());
  const key = getMemoryHealthKey(useSettingsStore.getState());
  act(() => memoryHealthTracker.record(key, 'error', Date.now()));
  expect(hook.result.current).toBe('error');
  act(() => memoryHealthTracker.record(key, 'ok', Date.now()));
  expect(hook.result.current).toBe('ok');
});
