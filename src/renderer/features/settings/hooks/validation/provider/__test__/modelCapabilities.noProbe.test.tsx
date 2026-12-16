// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ probe: vi.fn() }));
vi.mock('renderer/application/runtime/bootstrap/modelCapabilityRuntime', () => ({ refreshModelCapabilitiesForCredential: mocks.probe }));
import { useProviderModelCapabilities } from '../useProviderModelCapabilities';
it('目录同步时更新缓存不自动触发模型能力探测', () => {
  const hook = renderHook(() => useProviderModelCapabilities({ setAiModelCapabilitiesBySource: vi.fn() }));
  act(() => hook.result.current.syncProviderModelCapabilities('deepseek', {}, 'byok', { credentialId: 'key', secretsProfileId: 'profile' }));
  expect(mocks.probe).not.toHaveBeenCalled();
});
