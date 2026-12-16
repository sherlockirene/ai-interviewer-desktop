// Shared authorization center contract for global and provider-level lanes.
import type { PermissionId, PermissionStatus } from './types';

/** Permission lanes with strict scope boundaries. */
export type AuthorizationLane =
  | 'global_mic'
  | 'provider_speech'
  | 'screen_capture';

/** Input for authorization center detect action. */
export type AuthorizationDetectInput = {
  lane: AuthorizationLane;
};

/** Input for authorization center authorize action. */
export type AuthorizationAuthorizeInput = {
  lane: AuthorizationLane;
};

/** 中文：需要实际验证来源能力的授权探针输入；当前覆盖系统音频和 OCR 屏幕来源。 */
export type AuthorizationProbeInput = {
  /** 中文：来源使用的统一屏幕采集权限车道。 */
  lane: 'screen_capture';
  /** 中文：本次需要验证的实际来源能力。 */
  source: 'system_audio' | 'screen_capture';
};

export type AuthorizationPhase = 'detect_result' | 'authorize_result';

export type AuthorizationResultCode =
  | 'ok'
  | 'needs_attention'
  | 'authorization_incomplete'
  | 'unsupported_platform'
  | 'mic_request_failed'
  | 'mic_settings_open_failed'
  | 'speech_request_failed'
  | 'speech_helper_unavailable'
  | 'speech_settings_open_failed'
  | 'screen_capture_denied'
  | 'screen_capture_settings_open_failed'
  | 'unknown';

export type AuthorizationRecoveryAction =
  | 'request'
  | 'open_settings'
  | 'retry'
  | 'none';

/** 中文：权限中心结合系统状态与实际探针计算出的有效能力状态。 */
export type PermissionEffectiveStatus =
  | 'checking'
  | 'available'
  | 'needs_user_action'
  | 'unavailable';

/** 中文：权限状态的证据来源，用于区分系统声明和实际能力验证。 */
export type PermissionObservationEvidence =
  | 'system_status'
  | 'active_probe'
  | 'not_verified';

/** 中文：来源能力探针失败的稳定分类，跨 Main/Preload/Renderer 传递。 */
export type SourceCapabilityErrorCode =
  | 'no_audio_track'
  | 'probe_timeout'
  | 'probe_failed';

/** 中文：当前权限状态对应的下一步用户动作。 */
export type PermissionObservationAction =
  | 'none'
  | 'native_prompt'
  | 'open_settings'
  | 'retry'
  | 'switch_source';

/** 中文：权限中心跨进程交付的原始状态与有效能力观察结果。 */
export type PermissionObservation = Readonly<{
  /** 中文：权限中心中的稳定权限标识；screen 对应屏幕录制/系统音频权限。 */
  permissionId: PermissionId;
  /** 中文：操作系统返回的原始授权状态，用于诊断和审计。 */
  rawStatus: PermissionStatus;
  /** 中文：应用根据原始状态和实际探针得到的有效能力状态。 */
  effectiveStatus: PermissionEffectiveStatus;
  /** 中文：证明当前状态的来源。 */
  evidence: PermissionObservationEvidence;
  /** 中文：用户当前可以执行的恢复动作。 */
  action: PermissionObservationAction;
  /** 中文：最近一次完成检测的时间戳。 */
  checkedAt: number;
}>;

/**
 * 中文：构造不可变权限观察结果，保证后续层只消费统一契约。
 *
 * @param input 中文：权限中心已经完成归一化的观察字段。
 */
export const createPermissionObservation = (
  /** 中文：本次权限检测的原始状态、有效能力和证据。 */
  input: PermissionObservation
): PermissionObservation => ({
  ...input,
});

/** Global microphone snapshot (app-wide lane). */
export type GlobalMicAuthorizationSnapshot = {
  /** 中文：麦克风权限的统一原始/有效观察结果。 */
  observation?: PermissionObservation;
  status: PermissionStatus;
  needsAttention: boolean;
  recommendedAction: 'request' | 'open_settings' | 'none';
};

/** Provider-level speech snapshot (macOS `macos` provider lane). */
export type ProviderSpeechAuthorizationSnapshot = {
  /** 中文：语音识别权限的统一原始/有效观察结果。 */
  observation?: PermissionObservation;
  speechStatus:
    | 'authorized'
    | 'denied'
    | 'restricted'
    | 'not_determined'
    | 'unknown';
  needsAttention: boolean;
  /** 中文：未决定时可直接触发原生弹窗，拒绝或受限时才打开系统设置。 */
  recommendedAction: 'request' | 'open_settings' | 'none';
};

/** Screen capture authorization snapshot (app-wide lane). */
export type ScreenCaptureAuthorizationSnapshot = {
  /** 中文：屏幕录制权限的统一原始/有效观察结果。 */
  observation?: PermissionObservation;
  /** 中文：操作系统是否已授予当前应用屏幕采集权限；旧快照可暂时缺省。 */
  permissionGranted?: boolean;
  /** 中文：当前来源是否已经被实际采集探针证明可用；旧快照可暂时缺省。 */
  capabilityAvailable?: boolean;
  /** 中文：能力结论对应的实际来源；仅主动探针结果填写。 */
  source?: 'system_audio' | 'screen_capture';
  /** 中文：来源能力探针失败的底层分类；不把超时伪装成权限拒绝。 */
  capabilityErrorCode?: SourceCapabilityErrorCode;
  status: PermissionStatus;
  needsAttention: boolean;
  /** 中文：屏幕来源不可用但系统状态已授权时，建议重新检测而非重复打开设置。 */
  recommendedAction: 'request' | 'open_settings' | 'retry' | 'none';
  requiresManualSetup: boolean;
};

/** Structured center result payload used for detect and authorize. */
export type AuthorizationCenterResult = {
  requestId: string;
  lane: AuthorizationLane;
  phase: AuthorizationPhase;
  resultCode: AuthorizationResultCode;
  ok: boolean;
  observedAt: number;
  actionPath: string[];
  recoveryActions: AuthorizationRecoveryAction[];
  globalMic?: GlobalMicAuthorizationSnapshot;
  providerSpeech?: ProviderSpeechAuthorizationSnapshot;
  screenCapture?: ScreenCaptureAuthorizationSnapshot;
};
