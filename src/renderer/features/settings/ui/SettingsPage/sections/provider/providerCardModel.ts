// Shared presentation model helpers for provider cards.
import type { AppErrorCode } from 'shared/appError';
import type { MacosSttAuthorizationStatus } from 'shared/stt/types';

import type { AvailableText } from '../../types/SettingsProviderSection.types';

/** 中文：设置页授权按钮的唯一动作语义，由真实状态推导，不由组件猜测。 */
export type MacosAuthAction = 'none' | 'request' | 'open_settings' | 'check';

export const hasProviderError = (errorCode: AppErrorCode | null): boolean =>
  Boolean(errorCode);

/**
 * 中文：设置页只展示 macOS Speech Provider 的基础授权，不读取音频来源权限。
 */
export const resolveMacosAuthPresentation = (input: {
  text: AvailableText;
  macosAuthStatus?: MacosSttAuthorizationStatus | null;
  macosAuthErrorCode?: string | null;
}) => {
  const speechStatus = input.macosAuthStatus?.speech ?? 'unknown';
  const isSpeechAuthorized = speechStatus === 'authorized';
  const isAuthorized = isSpeechAuthorized;
  const authAction: MacosAuthAction = isAuthorized
    ? 'none'
    : !isSpeechAuthorized
      ? speechStatus === 'not_determined'
        ? 'request'
        : speechStatus === 'unknown'
          ? 'check'
          : 'open_settings'
      : 'open_settings';
  const authActionLabel =
    authAction === 'none'
      ? null
      : authAction === 'request'
        ? input.text.authStatusRequestAccess
        : authAction === 'open_settings'
          ? input.text.authStatusOpenSettings
          : input.text.authStatusCheck;
  const authStatusMessage = !isSpeechAuthorized
    ? speechStatus === 'not_determined'
      ? input.text.authStatusNeedsAccess
      : (input.text.authStatusStateMessages[speechStatus] ??
        input.text.authStatusStateMessages.unknown)
    : null;
  const authErrorMessage = input.macosAuthErrorCode
    ? input.text.authStatusErrorMessages[input.macosAuthErrorCode]
    : null;
  return {
    speechStatus,
    isSpeechAuthorized,
    /** 中文：Provider 基础语音识别权限是否已授权。 */
    isAuthorized,
    authAction,
    authActionLabel,
    authStatusMessage,
    authErrorMessage,
  };
};
