// @vitest-environment happy-dom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { AuthorizationCenterResult } from 'shared/permissions/authorizationContract';
import { useSttSourcePermissionState } from '../useSttSourcePermissionState';

/** 中文：构造 Hook 测试使用的最小授权中心结果。 */
const createAuthorizationResult = (
  /** 中文：本次测试覆盖的授权车道和快照字段。 */
  overrides: Partial<AuthorizationCenterResult>
): AuthorizationCenterResult => ({
  requestId: 'test:source',
  lane: 'global_mic',
  phase: 'detect_result',
  resultCode: 'ok',
  ok: true,
  observedAt: 1,
  actionPath: [],
  recoveryActions: ['none'],
  ...overrides,
});

/** 中文：构造已经通过主动探针的系统音频结果。 */
const createAvailableSystemAudioResult = (): AuthorizationCenterResult =>
  createAuthorizationResult({
    lane: 'screen_capture',
    screenCapture: {
      status: 'granted',
      needsAttention: false,
      recommendedAction: 'none',
      requiresManualSetup: true,
      observation: {
        permissionId: 'screen',
        rawStatus: 'granted',
        effectiveStatus: 'available',
        evidence: 'active_probe',
        action: 'none',
        checkedAt: 2,
      },
    },
  });

describe('useSttSourcePermissionState', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('启动时只读取系统音频权限，明确请求时才启动实际探针', async () => {
    const detect = vi.fn(({ lane }: { lane: string }) =>
      lane === 'screen_capture'
        ? Promise.resolve(
            createAuthorizationResult({
              lane: 'screen_capture',
              screenCapture: {
                status: 'granted',
                needsAttention: false,
                recommendedAction: 'retry',
                requiresManualSetup: true,
              },
            })
          )
        : Promise.resolve(
            createAuthorizationResult({
              globalMic: {
                status: 'granted',
                needsAttention: false,
                recommendedAction: 'none',
              },
            })
          )
    );
    const probe = vi
      .fn()
      .mockResolvedValue(createAvailableSystemAudioResult());

    const { result } = renderHook(() =>
      useSttSourcePermissionState({
        authorization: { detect, authorize: vi.fn(), probe },
        otherSourceKind: 'system_audio',
        selfSourceKind: 'audio_device',
      })
    );

    await waitFor(() => {
      expect(result.current.other.status).toBe('needs_verification');
      expect(result.current.self.status).toBe('available');
    });

    expect(probe).not.toHaveBeenCalled();
    expect(detect).toHaveBeenCalledWith({ lane: 'screen_capture' });
    expect(detect).toHaveBeenCalledWith({ lane: 'global_mic' });

    await act(async () => {
      await result.current.requestPermission('other');
    });

    expect(probe).toHaveBeenCalledWith({
      lane: 'screen_capture',
      source: 'system_audio',
    });
    expect(result.current.other.status).toBe('available');
  });

  it('窗口重新获得焦点时只检测系统权限且不降级已验证来源', async () => {
    const detect = vi.fn().mockResolvedValue(
      createAuthorizationResult({
        lane: 'screen_capture',
        screenCapture: {
          status: 'granted',
          needsAttention: false,
          recommendedAction: 'retry',
          requiresManualSetup: true,
        },
      })
    );
    const probe = vi
      .fn()
      .mockResolvedValue(createAvailableSystemAudioResult());

    const { result } = renderHook(() =>
      useSttSourcePermissionState({
        authorization: { detect, authorize: vi.fn(), probe },
        otherSourceKind: 'system_audio',
        selfSourceKind: null,
      })
    );

    await waitFor(() => {
      expect(result.current.other.status).toBe('needs_verification');
    });

    await act(async () => {
      await result.current.requestPermission('other');
    });
    expect(result.current.other.status).toBe('available');

    probe.mockClear();
    detect.mockClear();
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(detect).toHaveBeenCalledWith({ lane: 'screen_capture' });
      expect(result.current.other.status).toBe('available');
    });
    expect(probe).not.toHaveBeenCalled();
  });

  it('请求己方麦克风权限后重新检测，不能改变对方来源状态', async () => {
    let microphoneDetectCount = 0;
    const detect = vi.fn(({ lane }: { lane: string }) => {
      if (lane === 'screen_capture') {
        return Promise.resolve(
          createAuthorizationResult({
            lane: 'screen_capture',
            screenCapture: {
              status: 'granted',
              needsAttention: false,
              recommendedAction: 'retry',
              requiresManualSetup: true,
            },
          })
        );
      }
      microphoneDetectCount += 1;
      return Promise.resolve(
        createAuthorizationResult({
          globalMic: {
            status: microphoneDetectCount === 1 ? 'denied' : 'granted',
            needsAttention: microphoneDetectCount === 1,
            recommendedAction:
              microphoneDetectCount === 1 ? 'open_settings' : 'none',
          },
        })
      );
    });
    const authorize = vi.fn().mockResolvedValue(
      createAuthorizationResult({
        resultCode: 'needs_attention',
        ok: false,
      })
    );
    const { result } = renderHook(() =>
      useSttSourcePermissionState({
        authorization: {
          detect,
          authorize,
          probe: vi.fn().mockResolvedValue(createAvailableSystemAudioResult()),
        },
        otherSourceKind: 'system_audio',
        selfSourceKind: 'audio_device',
      })
    );

    await waitFor(() => {
      expect(result.current.self.status).toBe('needs_user_action');
      expect(result.current.other.status).toBe('needs_verification');
    });

    await act(async () => {
      await result.current.requestPermission('self');
    });

    expect(authorize).toHaveBeenCalledWith({ lane: 'global_mic' });
    expect(result.current.self.status).toBe('available');
    expect(result.current.other.status).toBe('needs_verification');
  });

  it('来源切换后迟到的旧探针结果不能覆盖新来源状态', async () => {
    let resolveFirstProbe!: (value: AuthorizationCenterResult) => void;
    const firstProbe = new Promise<AuthorizationCenterResult>(resolve => {
      resolveFirstProbe = resolve;
    });
    const probe = vi.fn().mockReturnValueOnce(firstProbe);
    const detect = vi.fn(({ lane }: { lane: string }) =>
      lane === 'screen_capture'
        ? Promise.resolve(
            createAuthorizationResult({
              lane: 'screen_capture',
              screenCapture: {
                status: 'granted',
                needsAttention: false,
                recommendedAction: 'retry',
                requiresManualSetup: true,
              },
            })
          )
        : Promise.resolve(
            createAuthorizationResult({
              globalMic: {
                status: 'granted',
                needsAttention: false,
                recommendedAction: 'none',
              },
            })
          )
    );
    const { result, rerender } = renderHook(
      ({ otherSourceKind }: { otherSourceKind: 'system_audio' | 'audio_device' }) =>
        useSttSourcePermissionState({
          authorization: {
            detect,
            authorize: vi.fn(),
            probe,
          },
          otherSourceKind,
          selfSourceKind: null,
        }),
      {
        initialProps: {
          otherSourceKind: 'system_audio' as
            | 'system_audio'
            | 'audio_device',
        },
      }
    );

    await waitFor(() => {
      expect(result.current.other.status).toBe('needs_verification');
    });
    let activeRequest!: Promise<void>;
    await act(async () => {
      activeRequest = result.current.requestPermission('other');
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(probe).toHaveBeenCalledWith({
        lane: 'screen_capture',
        source: 'system_audio',
      });
    });

    await act(async () => {
      rerender({ otherSourceKind: 'audio_device' });
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(result.current.other.sourceKind).toBe('audio_device');
      expect(result.current.other.status).toBe('available');
    });

    await act(async () => {
      resolveFirstProbe(
        createAuthorizationResult({
          lane: 'screen_capture',
          resultCode: 'needs_attention',
          ok: false,
          screenCapture: {
            status: 'denied',
            needsAttention: true,
            recommendedAction: 'open_settings',
            requiresManualSetup: true,
          },
        })
      );
      await activeRequest;
    });

    expect(result.current.other.sourceKind).toBe('audio_device');
    expect(result.current.other.status).toBe('available');
  });

  it('已经授权但尚未完成探针时点击重新检测不会重复请求系统授权', async () => {
    const detect = vi.fn().mockResolvedValue(
      createAuthorizationResult({
        lane: 'screen_capture',
        screenCapture: {
          status: 'granted',
          needsAttention: false,
          recommendedAction: 'none',
          requiresManualSetup: true,
        },
      })
    );
    const authorize = vi.fn();
    const { result } = renderHook(() =>
      useSttSourcePermissionState({
        authorization: { detect, authorize },
        otherSourceKind: 'system_audio',
        selfSourceKind: null,
      })
    );

    await waitFor(() => {
      expect(result.current.other.status).toBe('needs_verification');
      expect(result.current.other.action).toBe('retry');
    });

    await act(async () => {
      await result.current.requestPermission('other');
    });

    expect(authorize).not.toHaveBeenCalled();
    expect(detect).toHaveBeenCalledTimes(2);
  });

  it('授权动作完成后先被动读取状态，不能在失去用户手势后立刻启动主动探针', async () => {
    let detectCount = 0;
    const detect = vi.fn().mockImplementation(() => {
      detectCount += 1;
      return Promise.resolve(
        createAuthorizationResult({
          lane: 'screen_capture',
          screenCapture:
            detectCount === 1
              ? {
                  status: 'not_determined',
                  needsAttention: true,
                  recommendedAction: 'request',
                  requiresManualSetup: true,
                }
              : {
                  status: 'granted',
                  needsAttention: false,
                  recommendedAction: 'none',
                  requiresManualSetup: true,
                },
        })
      );
    });
    const authorize = vi.fn().mockResolvedValue(
      createAuthorizationResult({
        lane: 'screen_capture',
        screenCapture: {
          status: 'granted',
          needsAttention: false,
          recommendedAction: 'none',
          requiresManualSetup: true,
        },
      })
    );
    const probe = vi.fn().mockResolvedValue(createAvailableSystemAudioResult());

    const { result } = renderHook(() =>
      useSttSourcePermissionState({
        authorization: { detect, authorize, probe },
        otherSourceKind: 'system_audio',
        selfSourceKind: null,
      })
    );

    await waitFor(() => {
      expect(result.current.other.status).toBe('needs_user_action');
      expect(result.current.other.action).toBe('request');
    });

    await act(async () => {
      await result.current.requestPermission('other');
    });

    expect(authorize).toHaveBeenCalledWith({ lane: 'screen_capture' });
    expect(probe).not.toHaveBeenCalled();
    expect(result.current.other.status).toBe('needs_verification');
    expect(result.current.other.action).toBe('retry');
  });

  it('真实 STT 启动成功后可以把当前来源同步为可用', async () => {
    const detect = vi.fn().mockResolvedValue(
      createAuthorizationResult({
        lane: 'screen_capture',
        screenCapture: {
          status: 'granted',
          needsAttention: false,
          recommendedAction: 'retry',
          requiresManualSetup: true,
        },
      })
    );
    const { result } = renderHook(() =>
      useSttSourcePermissionState({
        authorization: { detect, authorize: vi.fn() },
        otherSourceKind: 'system_audio',
        selfSourceKind: null,
      })
    );

    await waitFor(() => {
      expect(result.current.other.status).toBe('needs_verification');
    });

    act(() => {
      result.current.confirmSourceAvailable('other');
    });

    expect(result.current.other).toMatchObject({
      status: 'available',
      evidence: 'active_probe',
      action: 'none',
      rawStatus: 'granted',
    });
  });

  it('系统音频已通过探针后切换设备再切回，不重复显示待验证', async () => {
    const detect = vi.fn(({ lane }: { lane: string }) =>
      lane === 'screen_capture'
        ? Promise.resolve(
            createAuthorizationResult({
              lane: 'screen_capture',
              screenCapture: {
                status: 'granted',
                needsAttention: false,
                recommendedAction: 'retry',
                requiresManualSetup: true,
              },
            })
          )
        : Promise.resolve(
            createAuthorizationResult({
              globalMic: {
                status: 'granted',
                needsAttention: false,
                recommendedAction: 'none',
              },
            })
          )
    );
    const probe = vi.fn().mockResolvedValue(createAvailableSystemAudioResult());
    type SourceSwitchProps = {
      otherSourceKind: 'system_audio' | 'audio_device';
    };
    const { result, rerender } = renderHook<
      ReturnType<typeof useSttSourcePermissionState>,
      SourceSwitchProps
    >(
      ({ otherSourceKind }: { otherSourceKind: 'system_audio' | 'audio_device' }) =>
        useSttSourcePermissionState({
          authorization: { detect, authorize: vi.fn(), probe },
          otherSourceKind,
          selfSourceKind: null,
        }),
      {
        initialProps: { otherSourceKind: 'system_audio' },
      }
    );

    await waitFor(() => {
      expect(result.current.other.status).toBe('needs_verification');
    });

    await act(async () => {
      await result.current.requestPermission('other');
    });
    expect(result.current.other.status).toBe('available');

    await act(async () => {
      rerender({ otherSourceKind: 'audio_device' });
    });
    await waitFor(() => {
      expect(result.current.other.sourceKind).toBe('audio_device');
      expect(result.current.other.status).toBe('available');
    });

    await act(async () => {
      rerender({ otherSourceKind: 'system_audio' });
    });
    await waitFor(() => {
      expect(result.current.other.sourceKind).toBe('system_audio');
      expect(result.current.other.status).toBe('available');
      expect(result.current.other.action).toBe('none');
    });
    expect(probe).toHaveBeenCalledTimes(1);
  });
});
