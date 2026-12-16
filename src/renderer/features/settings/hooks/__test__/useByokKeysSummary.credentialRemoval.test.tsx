// @vitest-environment jsdom
// 中文：集中管理删除精确凭据，不先切换用户正在使用的凭据。
import { act } from 'react';
import { renderHook, cleanup } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useByokKeysSummary } from '../useByokKeysSummary';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it.each(['aliyun', 'tencent-asr', 'ollama'])('deletes only the explicitly targeted %s credential without reading secrets or changing selection', async providerId => {
  const api = {
    listProfileProviderSnapshots: vi.fn().mockResolvedValue([]),
    removeCredential: vi.fn().mockResolvedValue(undefined),
    setLastUsedCredentialId: vi.fn(),
    readDefaultCredentialValue: vi.fn(),
  };
  vi.stubGlobal('window', { App: { byokSecrets: api } });
  const { result } = renderHook(() => useByokKeysSummary({ activeProfileId: 'current-profile' }));
  await act(async () => { await Promise.resolve(); });
  expect(result.current.deleteCredential).toBeTypeOf('function');
  await act(async () => { await result.current.deleteCredential({ providerId, secretsProfileId: 'target-profile', credentialId: 'target-key' }); });
  expect(api.removeCredential).toHaveBeenCalledWith(providerId, 'target-key', 'target-profile');
  expect(api.removeCredential).toHaveBeenCalledOnce();
  expect(api.setLastUsedCredentialId).not.toHaveBeenCalled();
  expect(api.readDefaultCredentialValue).not.toHaveBeenCalled();
});
