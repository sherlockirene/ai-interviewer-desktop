// @vitest-environment jsdom
// 中文：多个状态栏订阅共享健康结果，不各自触发服务探测。
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';

const mocks = vi.hoisted(() => ({ list: vi.fn(), key: 'a', state: {} as any }));
vi.mock('renderer/application/runtime/factories/longTermMemoryHealth', async importOriginal => {
  const actual = await importOriginal<typeof import('renderer/application/runtime/factories/longTermMemoryHealth')>();
  return { ...actual, getMemoryHealthKey: () => mocks.key };
});
vi.mock('renderer/facade/domain/SettingsFacade', () => ({ PreloadSettingsValidationFacade: class { listProviderModels = mocks.list; } }));
vi.mock('renderer/store/settings/useSettingsStore', () => ({
  useSettingsStore: Object.assign((select: (value: any) => unknown) => select(mocks.state), { getState: () => mocks.state }),
}));
import { useMemoryDependencyHealth } from '../useMemoryDependencyHealth';
import { capabilityHealthRegistry } from 'renderer/application/domain/providers/capabilityHealthRegistry';
import { memoryHealthTracker } from 'renderer/application/runtime/factories/longTermMemoryHealth';

function configure(model: string) {
  const binding = createCapabilityBinding({ domain: 'embedding', providerId: 'ollama', serviceId: 'embedding', source: 'byok', credentialId: 'c', secretsProfileId: 'p', modelId: model, validation: 'valid' });
  mocks.state = { longTermMemoryEnabled: true, capabilitySelectionByDomain: { embedding: { bindingId: binding.bindingId, modelId: model } }, capabilityBindingsById: { [binding.bindingId]: binding }, providerConfigs: { ollama: { baseUrl: 'http://127.0.0.1:11434' } } };
  return JSON.stringify([binding.bindingId, model, 'http://127.0.0.1:11434']);
}
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
it('多个状态栏只订阅共享健康结果，不各自发出模型目录请求', async () => {
  mocks.list.mockReset();
  const runtimeKey = configure('shared-test');
  const first = renderHook(() => useMemoryDependencyHealth(true));
  const second = renderHook(() => useMemoryDependencyHealth(true));
  act(() => capabilityHealthRegistry.record(runtimeKey, 'unavailable', 'service_unavailable', Date.now()));
  await waitFor(() => expect(first.result.current).toBe('service_unavailable'));
  expect(second.result.current).toBe('service_unavailable');
  expect(mocks.list).not.toHaveBeenCalled();
  first.unmount();
  second.unmount();
});
it('切换模型后不沿用旧模型健康结果，恢复时同步长期记忆状态', async () => {
  mocks.key = 'old';
  const old = configure('old-test');
  const hook = renderHook(() => useMemoryDependencyHealth(true));
  act(() => capabilityHealthRegistry.record(old, 'unavailable', 'model_missing', Date.now()));
  await waitFor(() => expect(hook.result.current).toBe('model_missing'));
  mocks.key = 'new';
  const next = configure('new-test');
  hook.rerender();
  expect(hook.result.current).toBe('unknown');
  act(() => capabilityHealthRegistry.record(next, 'healthy', null, Date.now()));
  await waitFor(() => expect(hook.result.current).toBe('ok'));
  expect(memoryHealthTracker.getProbe('new', Date.now())).toBe('ok');
  hook.unmount();
});
