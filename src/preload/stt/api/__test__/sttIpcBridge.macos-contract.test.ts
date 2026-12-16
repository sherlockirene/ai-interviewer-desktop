// Contract tests for macOS preload STT IPC bridge behavior.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AUTHORIZATION_CENTER_IPC_CHANNELS } from 'shared/permissions/authorizationIpc';
import { STT_IPC_CHANNELS } from 'shared/stt/ipc';
import type { SttSessionEventContext } from 'shared/stt/types';
import type { SttLocalProviderSessionEvent } from 'preload/ai/request/stt/sttProviderAdapter';
import {
  ensureAudioAccess,
  startMacosListening,
  subscribeMacosSttSessionEvents,
} from '../sttIpcBridge';

let invokeMock: ReturnType<typeof vi.fn>;
let onMock: ReturnType<typeof vi.fn>;
let removeListenerMock: ReturnType<typeof vi.fn>;

const legacyAuthStatusChannel = 'stt:auth-status';

vi.mock('electron', () => ({
  ipcRenderer: {
    invoke: (...args: unknown[]) => invokeMock(...args),
    on: (...args: unknown[]) => onMock(...args),
    removeListener: (...args: unknown[]) => removeListenerMock(...args),
  },
}));

const sessionContext: SttSessionEventContext = Object.freeze({
  /** 中文：原生启动测试的会话代次。 */
  sessionGeneration: 1,
  /** 中文：原生启动测试的并发隔离作用域。 */
  scopeKey: 'interview-session-1',
  /** 中文：原生启动测试的跨进程会话身份。 */
  sessionId: 'stt-session-1',
});

describe('sttIpcBridge macOS contract', () => {
  beforeEach(() => {
    invokeMock = vi.fn().mockImplementation(
      (channel: string, input?: { lane?: string }) => {
        if (
          channel === AUTHORIZATION_CENTER_IPC_CHANNELS.detect ||
          channel === AUTHORIZATION_CENTER_IPC_CHANNELS.authorize
        ) {
          const lane = input?.lane ?? 'global_mic';
          return Promise.resolve({
            requestId: `test:${lane}`,
            lane,
            phase:
              channel === AUTHORIZATION_CENTER_IPC_CHANNELS.detect
                ? 'detect_result'
                : 'authorize_result',
            resultCode: 'ok',
            ok: true,
            observedAt: 1,
            actionPath: [],
            recoveryActions: ['none'],
            ...(lane === 'global_mic'
              ? {
                  globalMic: {
                    status: 'granted',
                    needsAttention: false,
                    recommendedAction: 'none',
                  },
                }
              : lane === 'provider_speech'
                ? {
                    providerSpeech: {
                      speechStatus: 'authorized',
                      needsAttention: false,
                      recommendedAction: 'none',
                    },
                  }
                : {
                  screenCapture: {
                    status: 'granted',
                    needsAttention: false,
                    recommendedAction: 'none',
                    requiresManualSetup: true,
                  },
                }),
          });
        }
      return Promise.resolve(undefined);
      }
    );
    onMock = vi.fn();
    removeListenerMock = vi.fn();
  });

  it('通过统一本地事件端口归一化 macOS 文本、分段身份和错误', () => {
    const listener = vi.fn<(event: SttLocalProviderSessionEvent) => void>();
    const unsubscribe = subscribeMacosSttSessionEvents(listener);
    const transcriptHandler = onMock.mock.calls.find(
      call => call[0] === STT_IPC_CHANNELS.macosTranscript
    )?.[1] as ((event: unknown, envelope: unknown) => void) | undefined;
    const errorHandler = onMock.mock.calls.find(
      call => call[0] === STT_IPC_CHANNELS.error
    )?.[1] as ((event: unknown, envelope: unknown) => void) | undefined;

    transcriptHandler?.(null, {
      /** 中文：模拟 Main 进程发送的原生文本封装。 */
      event: {
        /** 中文：原生 Speech 自己生成的内部会话 ID，不等于公共会话 ID。 */
        sessionId: 'native-session-1',
        segmentId: 4,
        revision: 2,
        kind: 'partial',
        text: '本地增量',
      },
      /** 中文：原生事件所属的公共会话身份。 */
      context: sessionContext,
    });
    errorHandler?.(null, {
      /** 中文：模拟当前会话的原生失败错误。 */
      error: { code: 'retryable', reason: 'speech_runtime_error' },
      /** 中文：错误也必须携带同一份公共会话身份。 */
      context: sessionContext,
    });

    expect(listener).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        phase: 'partial',
        text: '本地增量',
        context: sessionContext,
        segmentIdentity: {
          /** 中文：统一分段身份必须使用公共 STT 会话 ID。 */
          sessionId: 'stt-session-1',
          segmentId: 4,
          revision: 2,
        },
      })
    );
    expect(listener).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        phase: 'failed',
        text: '',
        context: sessionContext,
        error: { code: 'retryable', reason: 'speech_runtime_error' },
      })
    );

    unsubscribe();
    expect(removeListenerMock).toHaveBeenCalledWith(
      STT_IPC_CHANNELS.macosTranscript,
      transcriptHandler
    );
    expect(removeListenerMock).toHaveBeenCalledWith(
      STT_IPC_CHANNELS.error,
      errorHandler
    );
  });

  it('uses only the declared microphone permission for native capture', async () => {
    await ensureAudioAccess({
      declaredPermissions: ['microphone'],
      capturePermissionPolicy: 'declared_only',
      sourcePermissions: ['microphone'],
    });

    expect(invokeMock).toHaveBeenCalledWith(
      AUTHORIZATION_CENTER_IPC_CHANNELS.detect,
      { lane: 'global_mic' }
    );
    expect(invokeMock).not.toHaveBeenCalledWith(
      AUTHORIZATION_CENTER_IPC_CHANNELS.detect,
      { lane: 'screen_capture' }
    );
  });

  it('uses the declared speech permission for a native capability', async () => {
    await ensureAudioAccess({
      /** 中文：macOS 原生能力声明需要语音识别权限。 */
      declaredPermissions: ['speech'],
      /** 中文：测试只验证能力声明，不根据输入设备补充权限。 */
      capturePermissionPolicy: 'declared_only',
    });

    expect(invokeMock).toHaveBeenCalledWith(
      AUTHORIZATION_CENTER_IPC_CHANNELS.detect,
      { lane: 'provider_speech' }
    );
  });

  it('uses screen permission for system capture according to the input policy', async () => {
    await ensureAudioAccess({
      declaredPermissions: [],
      /** 中文：系统音频 Source 声明屏幕录制权限。 */
      sourcePermissions: ['screen'],
      capturePermissionPolicy: 'declared_plus_input',
    });

    expect(invokeMock).toHaveBeenCalledWith(
      AUTHORIZATION_CENTER_IPC_CHANNELS.detect,
      { lane: 'screen_capture' }
    );
  });

  it('系统音频已在启动手势中准备时复用真实采集，不重复执行主动探针', async () => {
    let resolvePreparedCapture: (() => void) | undefined;
    /** 中文：模拟用户点击启动后已经开始的真实系统音频准备。 */
    const preparedCapture = new Promise<void>(resolve => {
      resolvePreparedCapture = resolve;
    });
    const authorization = {
      /** 中文：复用真实采集前仍需读取一次系统原始授权状态。 */
      detect: vi.fn().mockResolvedValue({
        resultCode: 'ok',
        ok: true,
        screenCapture: { status: 'granted' },
      }),
      /** 中文：原始权限已授权时不应跳转系统设置。 */
      authorize: vi.fn(),
      /** 中文：启动已有真实采集时不应再打开临时探针流。 */
      probe: vi.fn().mockResolvedValue({
        resultCode: 'ok',
        ok: true,
        screenCapture: {
          status: 'granted',
          source: 'system_audio',
          capabilityAvailable: true,
        },
      }),
    };

    let settled = false;
    const ensuring = ensureAudioAccess(
      {
        /** 中文：本次启动只需要系统音频来源声明的屏幕权限。 */
        declaredPermissions: [],
        sourcePermissions: ['screen'],
        capturePermissionPolicy: 'declared_plus_input',
      },
      authorization,
      {
        /** 中文：把用户手势边界已启动的真实采集准备交给权限收口。 */
        preparedCapture,
      }
    ).then(() => {
      settled = true;
    });

    await vi.waitFor(() => {
      expect(authorization.detect).toHaveBeenCalledWith({
        lane: 'screen_capture',
      });
    });
    expect(authorization.probe).not.toHaveBeenCalled();
    expect(settled).toBe(false);

    resolvePreparedCapture?.();
    await ensuring;
    expect(settled).toBe(true);
    expect(authorization.authorize).not.toHaveBeenCalled();
  });

  it('系统权限未授权时仍在授权后用主动探针验证来源能力', async () => {
    const authorization = {
      /** 中文：首次读取显示系统权限尚未授予。 */
      detect: vi.fn().mockResolvedValue({
        resultCode: 'needs_attention',
        ok: false,
        screenCapture: { status: 'denied' },
      }),
      /** 中文：模拟用户完成系统授权动作。 */
      authorize: vi.fn().mockResolvedValue({
        resultCode: 'ok',
        ok: true,
        screenCapture: { status: 'granted' },
      }),
      /** 中文：授权后仍需由来源探针确认系统音频真实可用。 */
      probe: vi.fn().mockResolvedValue({
        resultCode: 'ok',
        ok: true,
        screenCapture: {
          status: 'granted',
          permissionGranted: true,
          capabilityAvailable: true,
          source: 'system_audio',
        },
      }),
    };

    await ensureAudioAccess(
      {
        /** 中文：本次启动只需要系统音频来源声明的屏幕权限。 */
        declaredPermissions: [],
        sourcePermissions: ['screen'],
        capturePermissionPolicy: 'declared_plus_input',
      },
      authorization,
      {
        /** 中文：准备句柄存在不代表未授权状态已经拥有可用来源。 */
        preparedCapture: Promise.resolve(),
      }
    );

    expect(authorization.authorize).toHaveBeenCalledWith({
      lane: 'screen_capture',
    });
    expect(authorization.probe).toHaveBeenCalledWith({
      lane: 'screen_capture',
      source: 'system_audio',
    });
  });

  it('系统音频权限检查复用公共探针，不能把不可用状态当成已授权', async () => {
    const authorization = {
      /** 中文：测试确保屏幕原始状态与实际能力由同一个公共入口提供。 */
      detect: vi.fn(),
      /** 中文：测试授权失败后的系统设置动作。 */
      authorize: vi.fn(),
      /** 中文：测试实际系统音频采集能力探针。 */
      probe: vi.fn().mockResolvedValue({
        resultCode: 'needs_attention',
        ok: false,
        screenCapture: {
          status: 'unavailable',
          observation: {
            permissionId: 'screen',
            rawStatus: 'unavailable',
            effectiveStatus: 'unavailable',
            evidence: 'active_probe',
            action: 'retry',
            checkedAt: 2,
          },
        },
      }),
    };

    await expect(
      ensureAudioAccess(
        {
          /** 中文：系统音频来源只声明屏幕录制权限。 */
          declaredPermissions: [],
          sourcePermissions: ['screen'],
          capturePermissionPolicy: 'declared_plus_input',
        },
        authorization
      )
    ).rejects.toMatchObject({
      code: 'permission_denied',
      reason: 'screen_permission_denied',
    });
    expect(authorization.probe).toHaveBeenCalledWith({
      lane: 'screen_capture',
      source: 'system_audio',
    });
  });

  it('屏幕权限已授权但系统音频来源不可用时返回来源错误，不重复打开授权流程', async () => {
    const authorization = {
      /** 中文：模拟操作系统已授予屏幕权限。 */
      detect: vi.fn(),
      /** 中文：来源已获授权时不应再次跳转系统设置。 */
      authorize: vi.fn(),
      /** 中文：模拟系统音频主动探针未建立可用音频轨道。 */
      probe: vi.fn().mockResolvedValue({
        resultCode: 'needs_attention',
        ok: false,
        screenCapture: {
          status: 'granted',
          needsAttention: true,
          recommendedAction: 'retry',
          observation: {
            permissionId: 'screen',
            rawStatus: 'granted',
            effectiveStatus: 'unavailable',
            evidence: 'active_probe',
            action: 'retry',
            checkedAt: 2,
          },
        },
      }),
    };

    await expect(
      ensureAudioAccess(
        {
          /** 中文：系统音频来源只声明屏幕录制权限。 */
          declaredPermissions: [],
          sourcePermissions: ['screen'],
          capturePermissionPolicy: 'declared_plus_input',
        },
        authorization
      )
    ).rejects.toMatchObject({
      code: 'retryable',
      reason: 'capture_unavailable',
    });
    expect(authorization.authorize).not.toHaveBeenCalled();
  });

  it('STT 启动只消费来源能力字段，不把系统权限已授权当成来源可用', async () => {
    const authorization = {
      /** 中文：该测试不让 STT 桥重复读取操作系统权限。 */
      detect: vi.fn(),
      /** 中文：来源能力失败时不应再次打开已经授予的授权设置。 */
      authorize: vi.fn(),
      /** 中文：模拟系统权限已授予但主动来源能力验证失败。 */
      probe: vi.fn().mockResolvedValue({
        resultCode: 'ok',
        ok: true,
        screenCapture: {
          status: 'granted',
          /** 中文：系统屏幕权限有效。 */
          permissionGranted: true,
          /** 中文：统一契约明确告知来源当前不可用。 */
          capabilityAvailable: false,
          /** 中文：这份能力结论属于系统音频来源。 */
          source: 'system_audio',
          needsAttention: true,
          recommendedAction: 'retry',
          requiresManualSetup: true,
        },
      }),
    };

    await expect(
      ensureAudioAccess(
        {
          /** 中文：系统音频来源只声明屏幕采集权限。 */
          declaredPermissions: [],
          sourcePermissions: ['screen'],
          capturePermissionPolicy: 'declared_plus_input',
        },
        authorization
      )
    ).rejects.toMatchObject({
      code: 'retryable',
      reason: 'capture_unavailable',
    });
    expect(authorization.authorize).not.toHaveBeenCalled();
  });

  it('STT 不消费属于 OCR 的屏幕来源能力结论', async () => {
    const authorization = {
      /** 中文：验证来源身份不匹配时不会继续启动 STT。 */
      detect: vi.fn(),
      /** 中文：来源结论不属于 STT 时不应重复打开授权设置。 */
      authorize: vi.fn(),
      /** 中文：模拟 OCR 来源探针成功，但它不能代表系统音频来源。 */
      probe: vi.fn().mockResolvedValue({
        resultCode: 'ok',
        ok: true,
        screenCapture: {
          status: 'granted',
          /** 中文：系统屏幕权限已授予。 */
          permissionGranted: true,
          /** 中文：OCR 来源能力成功，STT 仍不可据此放行。 */
          capabilityAvailable: true,
          /** 中文：刻意返回 OCR 来源，验证执行意图隔离。 */
          source: 'screen_capture',
        },
      }),
    };

    await expect(
      ensureAudioAccess(
        {
          /** 中文：本次执行意图是系统音频 STT。 */
          declaredPermissions: [],
          sourcePermissions: ['screen'],
          capturePermissionPolicy: 'declared_plus_input',
        },
        authorization
      )
    ).rejects.toMatchObject({
      code: 'retryable',
      reason: 'capture_unavailable',
    });
    expect(authorization.authorize).not.toHaveBeenCalled();
  });

  it('preserves the concrete permission reason when the declared permission is denied', async () => {
    invokeMock = vi.fn().mockImplementation((channel: string, input?: { lane?: string }) => {
      if (channel === AUTHORIZATION_CENTER_IPC_CHANNELS.detect) {
        const lane = input?.lane ?? 'global_mic';
        return Promise.resolve({
          resultCode: 'needs_attention',
          ok: false,
          ...(lane === 'provider_speech'
            ? { providerSpeech: { speechStatus: 'denied' } }
            : { globalMic: { status: 'denied' } }),
        });
      }
      if (channel === AUTHORIZATION_CENTER_IPC_CHANNELS.authorize) {
        return Promise.resolve({
          resultCode: 'needs_attention',
          ok: false,
          providerSpeech: { speechStatus: 'denied' },
        });
      }
      return Promise.resolve(undefined);
    });

    await expect(
      ensureAudioAccess({
        declaredPermissions: ['speech'],
        capturePermissionPolicy: 'declared_only',
      })
    ).rejects.toMatchObject({
      code: 'permission_denied',
      reason: 'speech_permission_denied',
    });
  });

  it('does not perform a second permission request inside the macOS adapter bridge', async () => {
    await startMacosListening({ context: sessionContext });

    expect(invokeMock).toHaveBeenCalledWith(STT_IPC_CHANNELS.start, {
      context: sessionContext,
    });
    expect(invokeMock).not.toHaveBeenCalledWith(
      AUTHORIZATION_CENTER_IPC_CHANNELS.detect,
      expect.anything()
    );
    expect(invokeMock).not.toHaveBeenCalledWith(
      AUTHORIZATION_CENTER_IPC_CHANNELS.authorize,
      expect.anything()
    );
  });

  it('maps structured start errors to app error codes', async () => {
    invokeMock = vi.fn().mockImplementation((channel: string) => {
      if (channel === AUTHORIZATION_CENTER_IPC_CHANNELS.detect) {
        return Promise.resolve({
          resultCode: 'ok',
          globalMic: { status: 'granted' },
        });
      }
      if (channel === STT_IPC_CHANNELS.start) {
        return Promise.reject({ code: 'provider_not_configured' });
      }
      return Promise.resolve(undefined);
    });

    await expect(
      startMacosListening({ context: sessionContext })
    ).rejects.toMatchObject({
      code: 'provider_not_configured',
    });
  });

  it('原生启动失败时只透传原始错误，不再读取旧的 auth-status 权限旁路', async () => {
    const opaqueError = new Error('opaque-failure');
    invokeMock = vi.fn().mockImplementation((channel: string) => {
      if (channel === STT_IPC_CHANNELS.start) {
        return Promise.reject(opaqueError);
      }
      return Promise.resolve(undefined);
    });

    await expect(
      startMacosListening({ context: sessionContext })
    ).rejects.toBe(opaqueError);
    expect(invokeMock.mock.calls.map(([channel]) => channel)).not.toContain(
      legacyAuthStatusChannel
    );
  });

  it('外部音频启动不因麦克风未授权而误把原生错误映射成权限错误', async () => {
    invokeMock = vi.fn().mockImplementation((channel: string) => {
      if (channel === STT_IPC_CHANNELS.start) {
        return Promise.reject(new Error('opaque-failure'));
      }
      return Promise.resolve(undefined);
    });

    await expect(
      startMacosListening({
        /** 中文：外部系统音频来源由公共采集端负责。 */
        config: { audioSource: 'system_audio' },
        /** 中文：错误映射测试使用固定公共会话身份。 */
        context: sessionContext,
      })
    ).rejects.toThrow('opaque-failure');
    expect(invokeMock.mock.calls.map(([channel]) => channel)).not.toContain(
      legacyAuthStatusChannel
    );
  });

  it('缺失音频来源时不再按原生麦克风路径映射启动错误', async () => {
    invokeMock = vi.fn().mockImplementation((channel: string) => {
      if (channel === STT_IPC_CHANNELS.start) {
        return Promise.reject(new Error('opaque-failure'));
      }
      return Promise.resolve(undefined);
    });

    await expect(
      startMacosListening({
        /** 中文：模拟尚未携带来源快照的旧调用，验证不会恢复原生采集语义。 */
        context: sessionContext,
      })
    ).rejects.toThrow('opaque-failure');
    expect(invokeMock.mock.calls.map(([channel]) => channel)).not.toContain(
      legacyAuthStatusChannel
    );
  });
});
