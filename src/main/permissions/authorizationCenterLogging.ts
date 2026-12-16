// Logging helpers for AuthorizationCenter lane snapshots.
import type { Logger } from 'lib/logger/Logger';
import type { AuthorizationCenterResult } from 'shared/permissions/authorizationContract';
import type {
  AuthorizationBootstrapState,
  AuthorizationLane,
} from './authorizationCenterTypes';

type LogState = {
  lastDetectLogByLane: Partial<Record<AuthorizationLane, string>>;
  lastComposedLogByLane: Partial<Record<AuthorizationLane, string>>;
  hasLoggedBootstrapCheck: boolean;
};

type DetectLogInput = {
  logger: Logger;
  authLogVerbose: boolean;
  lane: AuthorizationLane;
  requestId: string;
  result: AuthorizationCenterResult;
  state: LogState;
  bootstrapState: AuthorizationBootstrapState;
};

/**
 * Logs detect snapshots while preserving existing dedupe semantics.
 */
export const logDetectSnapshot = (input: DetectLogInput): void => {
  if (!input.authLogVerbose) {
    logBootstrapSnapshotOnce(input);
    return;
  }

  const signature =
    input.lane === 'global_mic'
      ? `${input.result.ok}:${input.result.globalMic?.status ?? 'unknown'}`
      : input.lane === 'screen_capture'
        ? `${input.result.ok}:${input.result.screenCapture?.status ?? 'unknown'}:${input.result.resultCode}`
        : `${input.result.ok}:${
            input.result.providerSpeech?.speechStatus ?? 'unknown'
          }:${input.result.resultCode}`;
  if (input.state.lastDetectLogByLane[input.lane] === signature) {
    return;
  }

  input.state.lastDetectLogByLane[input.lane] = signature;
  input.logger.info('authorization.detect', {
    requestId: input.requestId,
    lane: input.lane,
    phase: input.result.phase,
    resultCode: input.result.resultCode,
    ok: input.result.ok,
    status: input.result.globalMic?.status ?? null,
    speechStatus: input.result.providerSpeech?.speechStatus ?? null,
    // 中文：屏幕录制权限车道的真实系统状态，供 STT 系统音频诊断使用。
    screenCaptureStatus: input.result.screenCapture?.status ?? null,
  });
};

type ComposedLogInput = {
  logger: Logger;
  authLogVerbose: boolean;
  lane: AuthorizationLane;
  payload: Record<string, unknown>;
  state: LogState;
};

/**
 * Logs composed status snapshots for verbose authorization tracing.
 */
export const logComposedSnapshot = (input: ComposedLogInput): void => {
  if (!input.authLogVerbose) {
    return;
  }

  const { requestId: _requestId, ...snapshot } = input.payload;
  const signature = JSON.stringify(snapshot);
  if (input.state.lastComposedLogByLane[input.lane] === signature) {
    return;
  }
  input.state.lastComposedLogByLane[input.lane] = signature;
  if (input.lane === 'global_mic') {
    input.logger.info(
      'authorization.global_mic.status_composed',
      input.payload
    );
    return;
  }
  input.logger.info(
    'authorization.provider_speech.status_composed',
    input.payload
  );
};

type AuthorizeLogInput = {
  logger: Logger;
  authLogVerbose: boolean;
  lane: AuthorizationLane;
  requestId: string;
  result: AuthorizationCenterResult;
};

/**
 * Logs authorize snapshots for verbose tracing.
 */
export const logAuthorizeSnapshot = (input: AuthorizeLogInput): void => {
  if (!input.authLogVerbose) {
    return;
  }

  input.logger.info('authorization.authorize', {
    requestId: input.requestId,
    lane: input.lane,
    phase: input.result.phase,
    resultCode: input.result.resultCode,
    ok: input.result.ok,
    path: input.result.actionPath,
    status: input.result.globalMic?.status ?? null,
    speechStatus: input.result.providerSpeech?.speechStatus ?? null,
    // 中文：记录授权动作完成后的屏幕录制权限状态，避免与 OCR 业务日志混淆。
    screenCaptureStatus: input.result.screenCapture?.status ?? null,
  });
};

const logBootstrapSnapshotOnce = (input: DetectLogInput): void => {
  if (input.state.hasLoggedBootstrapCheck) {
    return;
  }

  if (input.lane === 'global_mic') {
    input.bootstrapState.bootstrapGlobalMicCheck = input.result.resultCode;
  } else if (input.lane === 'provider_speech') {
    input.bootstrapState.bootstrapProviderSpeechCheck = input.result.resultCode;
  }

  input.state.hasLoggedBootstrapCheck = true;
  input.logger.info('authorization.bootstrap_check', {
    requestId: input.requestId,
    platform: process.platform,
    triggerLane: input.lane,
    microphonePermission: input.bootstrapState.bootstrapMicPermission,
    speechRecognitionPermission: input.bootstrapState.bootstrapSpeechPermission,
    globalMicCheck:
      input.bootstrapState.bootstrapGlobalMicCheck ?? 'not_checked',
    providerSpeechCheck:
      input.bootstrapState.bootstrapProviderSpeechCheck ?? 'not_checked',
    requiresAction:
      (input.bootstrapState.bootstrapGlobalMicCheck !== null &&
        input.bootstrapState.bootstrapGlobalMicCheck !== 'ok' &&
        input.bootstrapState.bootstrapGlobalMicCheck !==
          'unsupported_platform') ||
      (input.bootstrapState.bootstrapProviderSpeechCheck !== null &&
        input.bootstrapState.bootstrapProviderSpeechCheck !== 'ok' &&
        input.bootstrapState.bootstrapProviderSpeechCheck !==
          'unsupported_platform'),
  });
};

export type AuthorizationCenterLogState = LogState;
