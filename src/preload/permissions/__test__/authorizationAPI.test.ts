import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ipcRenderer } from 'electron';
import { createAuthorizationAPI } from '../authorizationAPI';

const preloadLoggerMock = vi.hoisted(() => ({
  /** 中文：记录授权探针失败，验证不会丢失底层诊断信息。 */
  warn: vi.fn(),
}));

vi.mock('electron', () => ({
  ipcRenderer: {
    invoke: vi.fn(),
  },
}));

vi.mock('../../logger', () => ({
  preloadLogger: preloadLoggerMock,
}));

describe('createAuthorizationAPI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('用户主动探针时先启动真实来源采集，再读取权限快照以保留用户手势', async () => {
    const callOrder: string[] = [];
    const probe = vi.fn().mockImplementation(() => {
      /** 中文：真实来源探针必须在 IPC 等待前启动，才能保留用户点击上下文。 */
      callOrder.push('probe');
      return Promise.resolve({
        source: 'screen_capture' as const,
        ok: true,
        evidence: 'active_probe' as const,
        errorCode: 'none' as const,
        checkedAt: 2,
      });
    });
    (ipcRenderer.invoke as ReturnType<typeof vi.fn>).mockImplementation(
      async () => {
        /** 中文：权限快照通过 IPC 返回，会跨越一次异步任务边界。 */
        callOrder.push('detect');
        return {
          requestId: 'screen:order',
          lane: 'screen_capture',
          phase: 'detect_result',
          resultCode: 'ok',
          ok: true,
          observedAt: 1,
          actionPath: [],
          recoveryActions: ['none'],
          screenCapture: {
            status: 'granted',
            needsAttention: false,
            recommendedAction: 'none',
            requiresManualSetup: true,
          },
        };
      }
    );
    const api = createAuthorizationAPI({
      /** 中文：注入可观测探针，验证权限快照不会抢先消耗用户手势。 */
      sourceCapabilityProbe: { probe },
    });

    await api.probe({
      lane: 'screen_capture',
      source: 'screen_capture',
    });

    expect(callOrder.slice(0, 2)).toEqual(['probe', 'detect']);
  });

  it('把实际系统音频探针成功合并为可用状态，即使系统原始状态滞后', async () => {
    (ipcRenderer.invoke as ReturnType<typeof vi.fn>).mockResolvedValue({
      requestId: 'screen:1',
      lane: 'screen_capture',
      phase: 'detect_result',
      resultCode: 'needs_attention',
      ok: false,
      observedAt: 1,
      actionPath: [],
      recoveryActions: ['open_settings'],
      screenCapture: {
        status: 'denied',
        needsAttention: true,
        recommendedAction: 'open_settings',
        requiresManualSetup: true,
      },
    });
    const api = createAuthorizationAPI({
      /** 中文：测试注入公共来源能力探针，模拟已能实际取得系统音频。 */
      sourceCapabilityProbe: {
        probe: vi.fn().mockResolvedValue({
          source: 'system_audio',
          ok: true,
          evidence: 'active_probe',
          errorCode: 'none',
          checkedAt: 2,
        }),
      },
    });

    await expect(
      api.probe({
        /** 中文：本次探针属于屏幕/系统音频授权能力。 */
        lane: 'screen_capture',
        /** 中文：实际需要验证的是系统音频来源。 */
        source: 'system_audio',
      })
    ).resolves.toMatchObject({
      resultCode: 'ok',
      ok: true,
      screenCapture: {
        status: 'denied',
        /** 中文：保留权限中心读取到的系统原始授权结论。 */
        permissionGranted: false,
        /** 中文：主动探针已经证明本次系统音频来源可以使用。 */
        capabilityAvailable: true,
        /** 中文：能力结论对应本次实际验证的来源。 */
        source: 'system_audio',
        needsAttention: false,
        observation: {
          permissionId: 'screen',
          rawStatus: 'denied',
          effectiveStatus: 'available',
          evidence: 'active_probe',
          action: 'none',
          checkedAt: 2,
        },
      },
    });
  });

  it('合并同一来源的并发能力探针，避免重复打开系统采集资源', async () => {
    (ipcRenderer.invoke as ReturnType<typeof vi.fn>).mockResolvedValue({
      requestId: 'screen:2',
      lane: 'screen_capture',
      phase: 'detect_result',
      resultCode: 'needs_attention',
      ok: false,
      observedAt: 1,
      actionPath: [],
      recoveryActions: ['open_settings'],
      screenCapture: {
        status: 'granted',
        needsAttention: false,
        recommendedAction: 'none',
        requiresManualSetup: true,
      },
    });
    const probe = vi.fn().mockResolvedValue({
      source: 'system_audio',
      ok: true,
      evidence: 'active_probe',
      errorCode: 'none',
      checkedAt: 3,
    });
    const api = createAuthorizationAPI({
      /** 中文：测试同一 Preload 授权入口只启动一个来源探针。 */
      sourceCapabilityProbe: { probe },
    });

    const first = api.probe({
      lane: 'screen_capture',
      source: 'system_audio',
    });
    const second = api.probe({
      lane: 'screen_capture',
      source: 'system_audio',
    });
    const [firstResult, secondResult] = await Promise.all([first, second]);

    expect(probe).toHaveBeenCalledTimes(1);
    expect(firstResult).toEqual(secondResult);
  });

  it('系统状态已授权但来源探针失败时只建议重新检测，不引导系统设置', async () => {
    (ipcRenderer.invoke as ReturnType<typeof vi.fn>).mockResolvedValue({
      requestId: 'screen:3',
      lane: 'screen_capture',
      phase: 'detect_result',
      resultCode: 'ok',
      ok: true,
      observedAt: 1,
      actionPath: [],
      recoveryActions: ['none'],
      screenCapture: {
        status: 'granted',
        needsAttention: false,
        recommendedAction: 'none',
        requiresManualSetup: false,
      },
    });
    const api = createAuthorizationAPI({
      /** 中文：模拟系统权限已开，但当前系统音频来源暂时无法建立。 */
      sourceCapabilityProbe: {
        probe: vi.fn().mockResolvedValue({
          source: 'system_audio',
          ok: false,
          evidence: 'active_probe',
          errorCode: 'probe_failed',
          checkedAt: 4,
        }),
      },
    });

    await expect(
      api.probe({
        /** 中文：本次探针属于系统音频来源。 */
        lane: 'screen_capture',
        source: 'system_audio',
      })
    ).resolves.toMatchObject({
      resultCode: 'needs_attention',
      ok: false,
      recoveryActions: ['retry'],
      screenCapture: {
        status: 'granted',
        /** 中文：系统权限仍然有效，失败的是来源能力而非授权本身。 */
        permissionGranted: true,
        /** 中文：主动探针未能建立可用的系统音频来源。 */
        capabilityAvailable: false,
        /** 中文：失败结论对应系统音频来源。 */
        source: 'system_audio',
        /** 中文：超时/失败原因必须随统一授权结果交给上层。 */
        capabilityErrorCode: 'probe_failed',
        needsAttention: true,
        recommendedAction: 'retry',
        requiresManualSetup: true,
        observation: {
          rawStatus: 'granted',
          effectiveStatus: 'unavailable',
          action: 'retry',
        },
      },
    });

    expect(preloadLoggerMock.warn).toHaveBeenCalledWith(
      'authorization.source_probe_failed',
      expect.objectContaining({
        lane: 'screen_capture',
        source: 'system_audio',
        errorCode: 'probe_failed',
        elapsedMs: expect.any(Number),
      })
    );
  });

  it('macOS 系统音频仍通过实际来源探针确认能力，而不是只相信权限快照', async () => {
    (ipcRenderer.invoke as ReturnType<typeof vi.fn>).mockResolvedValue({
      requestId: 'screen:4',
      lane: 'screen_capture',
      phase: 'detect_result',
      resultCode: 'ok',
      ok: true,
      observedAt: 10,
      actionPath: [],
      recoveryActions: ['none'],
      screenCapture: {
        status: 'granted',
        needsAttention: false,
        recommendedAction: 'none',
        requiresManualSetup: true,
      },
    });
    const probe = vi.fn().mockResolvedValue({
      source: 'system_audio',
      ok: false,
      evidence: 'active_probe',
      errorCode: 'no_audio_track',
      checkedAt: 11,
    });
    const api = createAuthorizationAPI({
      sourceCapabilityProbe: { probe },
    });

    await expect(
      api.probe({
        lane: 'screen_capture',
        source: 'system_audio',
      })
    ).resolves.toMatchObject({
      ok: false,
      resultCode: 'needs_attention',
      screenCapture: {
        status: 'granted',
        /** 中文：记录操作系统返回的屏幕授权状态。 */
        permissionGranted: true,
        /** 中文：没有有效音频轨道时，来源能力必须为不可用。 */
        capabilityAvailable: false,
        /** 中文：本次验证的是系统音频来源。 */
        source: 'system_audio',
        needsAttention: true,
        recommendedAction: 'retry',
        observation: expect.objectContaining({
          rawStatus: 'granted',
          effectiveStatus: 'unavailable',
          evidence: 'active_probe',
          action: 'retry',
          checkedAt: 11,
        }),
      },
    });

    expect(probe).toHaveBeenCalledWith({ source: 'system_audio' });
  });

  it('缺少旧屏幕权限快照时仍按来源探针结果生成一致动作', async () => {
    (ipcRenderer.invoke as ReturnType<typeof vi.fn>).mockResolvedValue({
      /** 中文：模拟旧版本或异常 IPC 没有携带屏幕快照。 */
      requestId: 'screen:5',
      lane: 'screen_capture',
      phase: 'detect_result',
      resultCode: 'unknown',
      ok: false,
      observedAt: 1,
      actionPath: [],
      recoveryActions: [],
    });
    const api = createAuthorizationAPI({
      /** 中文：实际来源探针成功时，不应生成打开系统设置的错误动作。 */
      sourceCapabilityProbe: {
        probe: vi.fn().mockResolvedValue({
          source: 'system_audio',
          ok: true,
          evidence: 'active_probe',
          errorCode: 'none',
          checkedAt: 5,
        }),
      },
    });

    await expect(
      api.probe({
        /** 中文：本次仍然验证系统音频来源。 */
        lane: 'screen_capture',
        source: 'system_audio',
      })
    ).resolves.toMatchObject({
      resultCode: 'ok',
      ok: true,
      screenCapture: {
        permissionGranted: false,
        capabilityAvailable: true,
        source: 'system_audio',
        recommendedAction: 'none',
      },
    });
  });
});
