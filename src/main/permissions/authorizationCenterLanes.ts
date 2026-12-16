// Lane executors for AuthorizationCenter detect/authorize workflows.
import { shell, systemPreferences } from 'electron';

import type {
  AuthorizationCenterResult,
  ProviderSpeechAuthorizationSnapshot,
} from 'shared/permissions/authorizationContract';
import type {
  AuthorizationBootstrapState,
  SpeechDelegate,
} from './authorizationCenterTypes';
import {
  MICROPHONE_SETTINGS_URL,
  SPEECH_SETTINGS_URL,
  normalizeStatus,
} from './authorizationCenterUtils';

type CommonDetectInput = {
  requestId: string;
  actionPath: string[];
  bootstrapState: AuthorizationBootstrapState;
  buildGlobalMicResult: (
    input: Parameters<AuthorizationCenterResultBuilder>[0]
  ) => AuthorizationCenterResult;
  buildProviderSpeechResult: (
    input: Parameters<AuthorizationCenterSpeechResultBuilder>[0]
  ) => AuthorizationCenterResult;
};

type AuthorizationCenterResultBuilder = (input: {
  requestId: string;
  actionPath: string[];
  status: import('shared/permissions/types').PermissionStatus;
  resultCode: AuthorizationCenterResult['resultCode'];
  recoveryActions: AuthorizationCenterResult['recoveryActions'];
}) => AuthorizationCenterResult;

type AuthorizationCenterSpeechResultBuilder = (input: {
  requestId: string;
  actionPath: string[];
  speechStatus: ProviderSpeechAuthorizationSnapshot['speechStatus'];
  resultCode: AuthorizationCenterResult['resultCode'];
  recoveryActions: AuthorizationCenterResult['recoveryActions'];
}) => AuthorizationCenterResult;

type DetectGlobalMicInput = CommonDetectInput & {
  logComposedSnapshot: (
    lane: 'global_mic' | 'provider_speech',
    payload: Record<string, unknown>
  ) => void;
};

/**
 * Detect lane executor for global microphone authorization.
 */
export const detectGlobalMic = async (
  input: DetectGlobalMicInput
): Promise<AuthorizationCenterResult> => {
  if (process.platform !== 'darwin' && process.platform !== 'win32') {
    input.bootstrapState.bootstrapMicPermission = 'unavailable';
    input.bootstrapState.bootstrapGlobalMicCheck = 'unsupported_platform';
    return input.buildGlobalMicResult({
      requestId: input.requestId,
      actionPath: input.actionPath,
      status: 'unavailable',
      resultCode: 'unsupported_platform',
      recoveryActions: ['none'],
    });
  }

  const appMicStatus = normalizeStatus(
    systemPreferences.getMediaAccessStatus('microphone')
  );
  const status = appMicStatus;
  input.logComposedSnapshot('global_mic', {
    requestId: input.requestId,
    lane: 'global_mic',
    appMicStatus,
    effectiveStatus: status,
  });

  input.bootstrapState.bootstrapMicPermission = status;
  input.bootstrapState.bootstrapGlobalMicCheck =
    status === 'granted' ? 'ok' : 'needs_attention';

  return input.buildGlobalMicResult({
    requestId: input.requestId,
    actionPath: input.actionPath,
    status,
    resultCode: status === 'granted' ? 'ok' : 'needs_attention',
    recoveryActions:
      status === 'not_determined'
        ? ['request', 'open_settings']
        : status !== 'granted'
          ? ['open_settings', 'retry']
          : ['none'],
  });
};

type AuthorizeGlobalMicInput = {
  requestId: string;
  detectGlobalMic: (actionPath: string[]) => Promise<AuthorizationCenterResult>;
  logger: { warn: (event: string, payload: Record<string, unknown>) => void };
};

/**
 * Authorize lane executor for global microphone authorization.
 */
export const authorizeGlobalMic = async (
  input: AuthorizeGlobalMicInput
): Promise<AuthorizationCenterResult> => {
  const actionPath: string[] = ['detect'];
  const initial = await input.detectGlobalMic(actionPath);
  /** 中文：记录原生授权请求是否异常，避免后续检测抹平真实原因。 */
  let requestFailed = false;
  if (initial.globalMic?.status === 'granted') {
    return initial;
  }

  if (
    process.platform === 'darwin' &&
    initial.globalMic?.status === 'not_determined'
  ) {
    actionPath.push('request_microphone');
    try {
      const granted = await systemPreferences.askForMediaAccess('microphone');
      if (granted) {
        actionPath.push('detect_after_request');
        return input.detectGlobalMic(actionPath);
      }
    } catch (error) {
      requestFailed = true;
      input.logger.warn('authorization.global_mic.request_failed', {
        requestId: input.requestId,
        errorMessage: error instanceof Error ? error.message : String(error),
      });
    }
  }

  actionPath.push('open_microphone_settings');
  try {
    // Windows 读取系统隐私开关；askForMediaAccess 仅在 macOS 可用。
    await shell.openExternal(
      process.platform === 'win32'
        ? 'ms-settings:privacy-microphone'
        : MICROPHONE_SETTINGS_URL
    );
  } catch {
    const result = await input.detectGlobalMic(actionPath);
    return {
      ...result,
      ok: false,
      resultCode: 'mic_settings_open_failed',
      recoveryActions: ['open_settings', 'retry'],
    };
  }

  actionPath.push('detect_after_settings');
  const detected = await input.detectGlobalMic(actionPath);
  if (requestFailed && detected.resultCode !== 'ok') {
    return {
      ...detected,
      /** 中文：保留原生授权异常，避免被后续普通检测结果覆盖。 */
      resultCode: 'mic_request_failed',
    };
  }
  return detected;
};

type DetectProviderSpeechInput = CommonDetectInput & {
  speechDelegate: SpeechDelegate | null;
  logComposedSnapshot: (
    lane: 'global_mic' | 'provider_speech',
    payload: Record<string, unknown>
  ) => void;
};

/**
 * Detect lane executor for provider speech authorization.
 */
export const detectProviderSpeech = async (
  input: DetectProviderSpeechInput
): Promise<AuthorizationCenterResult> => {
  if (process.platform !== 'darwin') {
    input.bootstrapState.bootstrapSpeechPermission = 'unknown';
    input.bootstrapState.bootstrapProviderSpeechCheck = 'unsupported_platform';
    return input.buildProviderSpeechResult({
      requestId: input.requestId,
      actionPath: input.actionPath,
      speechStatus: 'unknown',
      resultCode: 'unsupported_platform',
      recoveryActions: ['none'],
    });
  }

  if (!input.speechDelegate) {
    input.bootstrapState.bootstrapSpeechPermission = 'unknown';
    input.bootstrapState.bootstrapProviderSpeechCheck =
      'speech_helper_unavailable';
    return input.buildProviderSpeechResult({
      requestId: input.requestId,
      actionPath: input.actionPath,
      speechStatus: 'unknown',
      resultCode: 'speech_helper_unavailable',
      recoveryActions: ['open_settings', 'retry'],
    });
  }

  try {
    const status = await input.speechDelegate.getAuthorizationStatus();
    input.bootstrapState.bootstrapSpeechPermission = status.speech;
    input.logComposedSnapshot('provider_speech', {
      requestId: input.requestId,
      lane: 'provider_speech',
      rawSpeechStatus: status.speech,
      rawMicStatus: status.microphone,
      speechGranted: status.speechGranted,
      micGranted: status.micGranted,
      rawBundleIdentifier: status.bundleIdentifier ?? null,
      rawExecutablePath: status.executablePath ?? null,
    });
    const snapshot: ProviderSpeechAuthorizationSnapshot = {
      speechStatus: status.speech,
      needsAttention: status.speech !== 'authorized',
      recommendedAction:
        status.speech === 'authorized'
          ? 'none'
          : status.speech === 'not_determined'
            ? 'request'
            : 'open_settings',
    };
    input.bootstrapState.bootstrapProviderSpeechCheck = snapshot.needsAttention
      ? 'needs_attention'
      : 'ok';
    return input.buildProviderSpeechResult({
      requestId: input.requestId,
      actionPath: input.actionPath,
      speechStatus: snapshot.speechStatus,
      resultCode: snapshot.needsAttention ? 'needs_attention' : 'ok',
      recoveryActions: snapshot.needsAttention
        ? status.speech === 'not_determined'
          ? ['request', 'open_settings']
          : ['open_settings', 'retry']
        : ['none'],
    });
  } catch {
    input.bootstrapState.bootstrapSpeechPermission = 'unknown';
    input.bootstrapState.bootstrapProviderSpeechCheck =
      'speech_helper_unavailable';
    return input.buildProviderSpeechResult({
      requestId: input.requestId,
      actionPath: input.actionPath,
      speechStatus: 'unknown',
      resultCode: 'speech_helper_unavailable',
      recoveryActions: ['open_settings', 'retry'],
    });
  }
};

type AuthorizeProviderSpeechInput = {
  requestId: string;
  speechDelegate: SpeechDelegate | null;
  logger: { warn: (event: string, payload: Record<string, unknown>) => void };
  detectProviderSpeech: (
    actionPath: string[]
  ) => Promise<AuthorizationCenterResult>;
};

/**
 * Authorize lane executor for provider speech authorization.
 */
export const authorizeProviderSpeech = async (
  input: AuthorizeProviderSpeechInput
): Promise<AuthorizationCenterResult> => {
  const actionPath: string[] = ['detect'];
  const initial = await input.detectProviderSpeech(actionPath);
  /** 中文：记录原生 Speech 授权请求是否异常，避免后续检测抹平真实原因。 */
  let requestFailed = false;
  if (initial.providerSpeech?.speechStatus === 'authorized') {
    return initial;
  }

  if (
    input.speechDelegate &&
    initial.providerSpeech?.speechStatus === 'not_determined'
  ) {
    actionPath.push('request_provider_speech');
    try {
      const requested = await input.speechDelegate.requestAuthorization();
      if (requested.speech === 'authorized') {
        actionPath.push('detect_after_request');
        return input.detectProviderSpeech(actionPath);
      }
    } catch (error) {
      requestFailed = true;
      input.logger.warn('authorization.provider_speech.request_failed', {
        requestId: input.requestId,
        errorMessage: error instanceof Error ? error.message : String(error),
      });
    }
  }

  actionPath.push('open_speech_settings');
  try {
    await shell.openExternal(SPEECH_SETTINGS_URL);
  } catch {
    const detected = await input.detectProviderSpeech(actionPath);
    return {
      ...detected,
      ok: false,
      resultCode: 'speech_settings_open_failed',
      recoveryActions: ['open_settings', 'retry'],
    };
  }

  actionPath.push('detect_after_settings');
  const detected = await input.detectProviderSpeech(actionPath);
  if (requestFailed && detected.resultCode !== 'ok') {
    return {
      ...detected,
      /** 中文：保留原生授权异常，避免被后续普通检测结果覆盖。 */
      resultCode: 'speech_request_failed',
    };
  }
  return detected;
};
