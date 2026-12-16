// @vitest-environment happy-dom
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useGlobalMicPermissionGate } from '../useGlobalMicPermissionGate';

/** 中文：构造全局麦克风车道返回的最小授权快照。 */
const createGlobalMicResult = (
  /** 中文：本次测试要展示的应用麦克风状态。 */
  status: 'granted' | 'denied'
) => ({
  requestId: 'test:global-mic',
  lane: 'global_mic' as const,
  phase: 'detect_result' as const,
  resultCode: status === 'granted' ? ('ok' as const) : ('needs_attention' as const),
  ok: status === 'granted',
  observedAt: Date.now(),
  actionPath: [],
  recoveryActions: status === 'granted' ? (['none'] as const) : (['retry'] as const),
  globalMic: {
    status,
    needsAttention: status !== 'granted',
    recommendedAction: status === 'granted' ? ('none' as const) : ('retry' as const),
  },
});

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
};

/** 中文：创建可控异步结果，模拟检测结果晚于授权结果返回。 */
const createDeferred = <T,>(): Deferred<T> => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(nextResolve => {
    resolve = nextResolve;
  });
  return { promise, resolve };
};

describe('useGlobalMicPermissionGate', () => {
  const originalPlatform = window.navigator.platform;

  afterEach(() => {
    Object.defineProperty(window.navigator, 'platform', {
      value: originalPlatform,
      configurable: true,
    });
    Object.defineProperty(window, 'App', {
      value: undefined,
      configurable: true,
    });
    vi.restoreAllMocks();
  });

  it('组件重新挂载时必须读取最新权限，不能恢复旧的模块级结果', async () => {
    Object.defineProperty(window.navigator, 'platform', {
      value: 'MacIntel',
      configurable: true,
    });
    const detect = vi
      .fn()
      .mockResolvedValueOnce(createGlobalMicResult('granted'))
      .mockResolvedValueOnce(createGlobalMicResult('denied'));
    Object.defineProperty(window, 'App', {
      configurable: true,
      value: {
        authorization: { detect },
      },
    });

    const first = renderHook(() => useGlobalMicPermissionGate());
    await waitFor(() => {
      expect(first.result.current.micPermissionStatus).toBe('granted');
    });
    first.unmount();

    const second = renderHook(() => useGlobalMicPermissionGate());
    await waitFor(() => {
      expect(second.result.current.micPermissionStatus).toBe('denied');
    });

    expect(detect).toHaveBeenCalledTimes(2);
    await act(async () => {
      second.unmount();
    });
  });

  it('授权完成后，挂载时发出的旧检测结果不能覆盖最新状态', async () => {
    Object.defineProperty(window.navigator, 'platform', {
      value: 'MacIntel',
      configurable: true,
    });
    const initialDetect = createDeferred<ReturnType<typeof createGlobalMicResult>>();
    const detect = vi.fn().mockReturnValue(initialDetect.promise);
    const authorize = vi
      .fn()
      .mockResolvedValue(createGlobalMicResult('granted'));
    Object.defineProperty(window, 'App', {
      configurable: true,
      value: {
        authorization: { detect, authorize },
      },
    });

    const mounted = renderHook(() => useGlobalMicPermissionGate());

    await act(async () => {
      mounted.result.current.requestMicPermission();
      await Promise.resolve();
    });
    expect(mounted.result.current.micPermissionStatus).toBe('granted');

    await act(async () => {
      initialDetect.resolve(createGlobalMicResult('denied'));
      await initialDetect.promise;
      await Promise.resolve();
    });

    expect(mounted.result.current.micPermissionStatus).toBe('granted');
    expect(detect).toHaveBeenCalledTimes(1);
    expect(authorize).toHaveBeenCalledTimes(1);
    mounted.unmount();
  });
});
