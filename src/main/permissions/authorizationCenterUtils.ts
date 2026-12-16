// Shared helpers for AuthorizationCenter status normalization and result building.
import type {
  AuthorizationCenterResult,
  ProviderSpeechAuthorizationSnapshot,
  ScreenCaptureAuthorizationSnapshot,
} from 'shared/permissions/authorizationContract';
import { createPermissionObservation as buildPermissionObservation } from 'shared/permissions/authorizationContract';
import type { PermissionStatus } from 'shared/permissions/types';

export const MICROPHONE_SETTINGS_URL =
  'x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone';
export const SPEECH_SETTINGS_URL =
  'x-apple.systempreferences:com.apple.preference.security?Privacy_SpeechRecognition';

export const normalizeStatus = (status: string): PermissionStatus => {
  switch (status) {
    case 'granted':
      return 'granted';
    case 'denied':
      return 'denied';
    case 'restricted':
      return 'restricted';
    case 'not-determined':
      return 'not_determined';
    default:
      return 'unavailable';
  }
};

export const buildRequestId = (lane: string) => {
  const randomPart = Math.random().toString(36).slice(2, 8);
  return `${lane}:${Date.now()}:${randomPart}`;
};

export const buildGlobalMicResult = (options: {
  requestId: string;
  actionPath: string[];
  status: PermissionStatus;
  resultCode: AuthorizationCenterResult['resultCode'];
  recoveryActions: AuthorizationCenterResult['recoveryActions'];
}): AuthorizationCenterResult => {
  const isUnsupported = options.resultCode === 'unsupported_platform';
  const needsAttention = isUnsupported ? false : options.status !== 'granted';
  return {
    requestId: options.requestId,
    lane: 'global_mic',
    phase: 'detect_result',
    resultCode: options.resultCode,
    ok: options.resultCode === 'ok',
    observedAt: Date.now(),
    actionPath: options.actionPath,
    recoveryActions: options.recoveryActions,
    globalMic: {
      status: options.status,
      needsAttention,
      recommendedAction: isUnsupported
        ? 'none'
        : options.status === 'not_determined'
          ? 'request'
          : needsAttention
            ? 'open_settings'
            : 'none',
    },
  };
};

export const buildProviderSpeechResult = (options: {
  requestId: string;
  actionPath: string[];
  speechStatus: ProviderSpeechAuthorizationSnapshot['speechStatus'];
  resultCode: AuthorizationCenterResult['resultCode'];
  recoveryActions: AuthorizationCenterResult['recoveryActions'];
}): AuthorizationCenterResult => {
  const isUnsupported = options.resultCode === 'unsupported_platform';
  const needsAttention = isUnsupported
    ? false
    : options.speechStatus !== 'authorized';
  return {
    requestId: options.requestId,
    lane: 'provider_speech',
    phase: 'detect_result',
    resultCode: options.resultCode,
    ok: options.resultCode === 'ok',
    observedAt: Date.now(),
    actionPath: options.actionPath,
    recoveryActions: options.recoveryActions,
    providerSpeech: {
      speechStatus: options.speechStatus,
      needsAttention,
      recommendedAction: isUnsupported
        ? 'none'
        : options.speechStatus === 'not_determined'
          ? 'request'
          : needsAttention
            ? 'open_settings'
            : 'none',
    },
  };
};

export const buildScreenCaptureResult = (options: {
  requestId: string;
  actionPath: string[];
  status: PermissionStatus;
  resultCode: AuthorizationCenterResult['resultCode'];
  recoveryActions: AuthorizationCenterResult['recoveryActions'];
}): AuthorizationCenterResult => {
  const observedAt = Date.now();
  const isUnsupported = options.resultCode === 'unsupported_platform';
  const effectiveStatus = isUnsupported
    ? 'unavailable'
    : options.status === 'granted'
      ? 'checking'
      : 'needs_user_action';
  const snapshot: ScreenCaptureAuthorizationSnapshot = {
    observation: buildPermissionObservation({
      /** 中文：屏幕权限由权限中心统一标识，供系统音频和 OCR 共享。 */
      permissionId: 'screen',
      /** 中文：保留操作系统本次返回的原始屏幕授权状态。 */
      rawStatus: options.status,
      /** 中文：仅系统状态尚未证明实际采集能力，等待公共探针确认。 */
      effectiveStatus,
      /** 中文：本次结果来自系统权限读取，而非实际采集探针。 */
      evidence: 'system_status',
      /** 中文：授权已给但尚未探针时允许重试，其余状态引导系统设置。 */
      action: isUnsupported
        ? 'none'
        : options.status === 'granted'
          ? 'retry'
          : 'open_settings',
      /** 中文：记录本次屏幕权限原始状态的时间。 */
      checkedAt: observedAt,
    }),
    /** 中文：原始检测只说明系统权限，不代表来源已经通过实际采集验证。 */
    permissionGranted: options.status === 'granted',
    /** 中文：本次尚未运行来源探针，能力状态必须保持未证明。 */
    capabilityAvailable: false,
    status: options.status,
    needsAttention: options.status !== 'granted',
    recommendedAction:
      options.resultCode === 'unsupported_platform'
        ? 'none'
        : options.status === 'not_determined'
          ? 'open_settings'
          : options.status !== 'granted'
            ? 'open_settings'
            : 'retry',
    requiresManualSetup: true,
  };

  return {
    requestId: options.requestId,
    lane: 'screen_capture',
    phase: 'detect_result',
    resultCode: options.resultCode,
    ok: options.status === 'granted',
    observedAt,
    actionPath: options.actionPath,
    recoveryActions: options.recoveryActions,
    screenCapture: snapshot,
  };
};
