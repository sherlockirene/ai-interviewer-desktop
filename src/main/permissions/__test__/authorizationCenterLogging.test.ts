// 权限中心日志回归测试：验证屏幕录制车道不会复用语音识别字段。
import { describe, expect, it, vi } from 'vitest';

import type { Logger } from 'lib/logger/Logger';
import type { AuthorizationCenterResult } from 'shared/permissions/authorizationContract';
import type {
  AuthorizationBootstrapState,
  AuthorizationLane,
} from '../authorizationCenterTypes';
import {
  logAuthorizeSnapshot,
  logDetectSnapshot,
} from '../authorizationCenterLogging';

/** 中文：构造屏幕录制车道的最小真实结果，保留日志需要的状态字段。 */
const createScreenResult = (
  status: 'granted' | 'denied'
): AuthorizationCenterResult => ({
  requestId: 'request-screen-1',
  lane: 'screen_capture',
  phase: 'detect_result',
  resultCode: status === 'granted' ? 'ok' : 'needs_attention',
  ok: status === 'granted',
  observedAt: 1,
  actionPath: ['detect'],
  recoveryActions: status === 'granted' ? ['none'] : ['open_settings'],
  screenCapture: {
    status,
    needsAttention: status !== 'granted',
    recommendedAction: status === 'granted' ? 'none' : 'open_settings',
    requiresManualSetup: true,
  },
});

/** 中文：为日志测试提供不产生副作用的 Logger 实现。 */
const createLogger = () =>
  ({
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  }) satisfies Logger;

/** 中文：构造权限日志去重状态，避免测试依赖进程级共享状态。 */
const createLogState = () => ({
  lastDetectLogByLane: {} as Partial<Record<AuthorizationLane, string>>,
  lastComposedLogByLane: {} as Partial<Record<AuthorizationLane, string>>,
  hasLoggedBootstrapCheck: false,
});

/** 中文：构造非 verbose 模式所需的启动检查状态。 */
const createBootstrapState = (): AuthorizationBootstrapState => ({
  bootstrapMicPermission: 'granted',
  bootstrapSpeechPermission: 'authorized',
  bootstrapGlobalMicCheck: null,
  bootstrapProviderSpeechCheck: null,
});

describe('authorizationCenterLogging', () => {
  it('记录屏幕录制车道的真实状态，不复用语音识别状态字段', () => {
    const logger = createLogger();
    const result = createScreenResult('denied');

    logDetectSnapshot({
      logger,
      authLogVerbose: true,
      lane: 'screen_capture',
      requestId: result.requestId,
      result,
      state: createLogState(),
      bootstrapState: createBootstrapState(),
    });

    expect(logger.info).toHaveBeenCalledWith(
      'authorization.detect',
      expect.objectContaining({
        lane: 'screen_capture',
        resultCode: 'needs_attention',
        status: null,
        speechStatus: null,
        screenCaptureStatus: 'denied',
      })
    );
  });

  it('记录屏幕录制授权动作的真实状态', () => {
    const logger = createLogger();
    const result = createScreenResult('denied');

    logAuthorizeSnapshot({
      logger,
      authLogVerbose: true,
      lane: 'screen_capture',
      requestId: result.requestId,
      result,
    });

    expect(logger.info).toHaveBeenCalledWith(
      'authorization.authorize',
      expect.objectContaining({
        lane: 'screen_capture',
        resultCode: 'needs_attention',
        screenCaptureStatus: 'denied',
      })
    );
  });

  it('首次启动检查命中屏幕车道时不污染语音识别检查字段', () => {
    const logger = createLogger();
    const bootstrapState = createBootstrapState();
    const state = createLogState();

    logDetectSnapshot({
      logger,
      authLogVerbose: false,
      lane: 'screen_capture',
      requestId: 'request-screen-bootstrap',
      result: createScreenResult('granted'),
      state,
      bootstrapState,
    });

    expect(bootstrapState.bootstrapProviderSpeechCheck).toBeNull();
    expect(logger.info).toHaveBeenCalledWith(
      'authorization.bootstrap_check',
      expect.objectContaining({
        triggerLane: 'screen_capture',
        providerSpeechCheck: 'not_checked',
        requiresAction: false,
      })
    );
  });
});
