// Lane executors for screen_capture authorization workflows.
import { shell, systemPreferences } from 'electron';

import type {
  AuthorizationCenterResult,
  AuthorizationRecoveryAction,
} from 'shared/permissions/authorizationContract';
import type { PermissionStatus } from 'shared/permissions/types';
import { normalizeStatus } from '../authorizationCenterUtils';

const SCREEN_CAPTURE_SETTINGS_URL =
  'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture';

type CommonDetectInput = {
  requestId: string;
  actionPath: string[];
  buildScreenCaptureResult: (input: {
    requestId: string;
    actionPath: string[];
    status: PermissionStatus;
    resultCode: AuthorizationCenterResult['resultCode'];
    recoveryActions: AuthorizationCenterResult['recoveryActions'];
  }) => AuthorizationCenterResult;
};

type DetectScreenCaptureInput = CommonDetectInput;

export const detectScreenCapture = async (
  input: DetectScreenCaptureInput
): Promise<AuthorizationCenterResult> => {
  if (process.platform === 'win32') {
    // Windows 没有 macOS 的屏幕 TCC 门禁；可用性由 preload 的真实采集探针确认。
    const result = input.buildScreenCaptureResult({
      requestId: input.requestId,
      actionPath: input.actionPath,
      status: 'granted',
      resultCode: 'ok',
      recoveryActions: ['retry'],
    });
    return {
      ...result,
      screenCapture: result.screenCapture
        ? { ...result.screenCapture, requiresManualSetup: false }
        : undefined,
    };
  }
  if (process.platform !== 'darwin') {
    return input.buildScreenCaptureResult({
      requestId: input.requestId,
      actionPath: input.actionPath,
      status: 'unavailable',
      resultCode: 'unsupported_platform',
      recoveryActions: ['none'],
    });
  }

  const status = normalizeStatus(
    systemPreferences.getMediaAccessStatus('screen')
  );

  const resultCode = status === 'granted' ? 'ok' : 'needs_attention';
  const recoveryActions: AuthorizationRecoveryAction[] =
    status === 'not_determined'
      ? ['open_settings']
      : status !== 'granted'
        ? ['open_settings', 'retry']
        : ['none'];

  return input.buildScreenCaptureResult({
    requestId: input.requestId,
    actionPath: input.actionPath,
    status,
    resultCode,
    recoveryActions,
  });
};

type AuthorizeScreenCaptureInput = {
  requestId: string;
  detectScreenCapture: (
    actionPath: string[]
  ) => Promise<AuthorizationCenterResult>;
  logger: { warn: (event: string, payload: Record<string, unknown>) => void };
};

export const authorizeScreenCapture = async (
  input: AuthorizeScreenCaptureInput
): Promise<AuthorizationCenterResult> => {
  const actionPath: string[] = ['detect'];
  const initial = await input.detectScreenCapture(actionPath);

  if (initial.screenCapture?.status === 'granted') {
    return { ...initial, phase: 'authorize_result' };
  }

  // 屏幕权限不支持程序化请求，直接打开设置
  actionPath.push('open_screen_capture_settings');
  try {
    await shell.openExternal(SCREEN_CAPTURE_SETTINGS_URL);
  } catch {
    const result = await input.detectScreenCapture(actionPath);
    return {
      ...result,
      ok: false,
      resultCode: 'screen_capture_settings_open_failed',
      recoveryActions: [
        'open_settings',
        'retry',
      ] as AuthorizationRecoveryAction[],
      phase: 'authorize_result',
    };
  }

  // 不立即检测，让用户有时间去设置
  return {
    ...initial,
    phase: 'authorize_result',
    actionPath: [...actionPath, 'waiting_for_user'],
    resultCode: 'authorization_incomplete',
    recoveryActions: ['retry'] as AuthorizationRecoveryAction[],
  };
};
