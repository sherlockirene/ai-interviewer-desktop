// macOS Speech 权限 Hook 的生命周期与并发结果回归测试。
// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { MacosSttAuthorizationStatus } from 'shared/stt/types';
import { useProviderSpeechPermissionGate } from '../validation/shared/useProviderSpeechPermissionGate';

type SpeechStatus = MacosSttAuthorizationStatus['speech'];

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
};

/** 中文：创建可控异步结果，模拟首次检测晚于授权结果返回。 */
const createDeferred = <T,>(): Deferred<T> => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(nextResolve => {
    resolve = nextResolve;
  });
  return { promise, resolve };
};

/** 中文：构造权限中心返回的最小 provider_speech 结果。 */
const createSpeechResult = (speechStatus: SpeechStatus) => ({
  providerSpeech: { speechStatus },
  resultCode: speechStatus === 'authorized' ? 'ok' : 'needs_attention',
});

describe('useProviderSpeechPermissionGate', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('授权结果不能被旧检测覆盖且重新挂载必须重新检测系统状态', async () => {
    Object.defineProperty(navigator, 'platform', {
      configurable: true,
      value: 'MacIntel',
    });

    const initialDetect = createDeferred<ReturnType<typeof createSpeechResult>>();
    const detect = vi
      .fn()
      .mockImplementationOnce(() => initialDetect.promise)
      .mockResolvedValueOnce(createSpeechResult('authorized'));
    const authorize = vi
      .fn()
      .mockResolvedValue(createSpeechResult('authorized'));

    vi.stubGlobal('window', {
      App: {
        authorization: { authorize, detect },
      },
    });

    const mounted = renderHook(() => useProviderSpeechPermissionGate());

    await act(async () => {
      await mounted.result.current.requestSpeechAuthorization();
    });
    expect(mounted.result.current.macosAuthStatus?.speech).toBe('authorized');

    await act(async () => {
      initialDetect.resolve(createSpeechResult('denied'));
      await initialDetect.promise;
    });
    expect(mounted.result.current.macosAuthStatus?.speech).toBe('authorized');

    mounted.unmount();

    const remounted = renderHook(() => useProviderSpeechPermissionGate());
    await act(async () => {
      await Promise.resolve();
    });

    expect(detect).toHaveBeenCalledTimes(2);
    expect(remounted.result.current.macosAuthStatus?.speech).toBe('authorized');
  });
});
