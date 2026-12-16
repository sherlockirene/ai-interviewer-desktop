// IPC bridge utilities for preload STT operations.
import { ipcRenderer } from 'electron';

import type { SttLocalProviderSessionEvent } from 'preload/ai/request/stt/sttProviderAdapter';
import type { AppError } from 'shared/appError';
import type {
  AuthorizationAuthorizeInput,
  AuthorizationCenterResult,
  AuthorizationDetectInput,
  AuthorizationProbeInput,
} from 'shared/permissions/authorizationContract';
import { AUTHORIZATION_CENTER_IPC_CHANNELS } from 'shared/permissions/authorizationIpc';
import {
  type SttAudioAccessPermission,
  type SttAudioAccessRequirement,
  resolveSttAudioAccessPermissions,
} from 'shared/stt/audioAccess';
import type {
  SttFileTranscriptionRequest,
  SttFileTranscriptionResult,
} from 'shared/stt/fileTranscription';
import { STT_IPC_CHANNELS } from 'shared/stt/ipc';
import type {
  MacosNativeTranscriptEvent,
  MacosNativeErrorEnvelope,
  MacosNativeTranscriptEnvelope,
  MacosSttStartInput,
} from 'shared/stt/macosNativeTranscriptEvent';
import type {
  SttAudioInput,
  SttInputDevice,
  SttListenConfig,
  SttTranscriptBoundary,
} from 'shared/stt/types';

const permissionToAuthorizationLane = {
  microphone: 'global_mic',
  screen: 'screen_capture',
  speech: 'provider_speech',
} as const satisfies Record<
  SttAudioAccessPermission,
  'global_mic' | 'provider_speech' | 'screen_capture'
>;

/** 中文：STT 权限检查使用的公共授权入口；不在 STT 桥内复制探针实现。 */
export type SttAuthorizationAccess = {
  /** 中文：读取一条系统权限车道的原始/归一化状态。 */
  detect: (
    /** 中文：本次检测的授权车道。 */
    input: AuthorizationDetectInput
  ) => Promise<AuthorizationCenterResult>;
  /** 中文：在用户明确触发后执行一条系统授权车道动作。 */
  authorize: (
    /** 中文：本次授权的车道。 */
    input: AuthorizationAuthorizeInput
  ) => Promise<AuthorizationCenterResult>;
  /** 中文：验证来源实际能力；系统音频权限检查时必须优先使用。 */
  probe?: (
    /** 中文：本次来源能力探针的输入。 */
    input: AuthorizationProbeInput
  ) => Promise<AuthorizationCenterResult>;
};

/** 中文：STT 启动阶段已经由用户手势开始的底层采集准备。 */
export type SttAudioAccessOptions = Readonly<{
  /** 中文：真实采集准备成功即证明当前系统音频来源可用。 */
  preparedCapture?: Promise<void>;
}>;

const isAudioPermissionAuthorized = (
  /** 中文：本次权限检查对应的音频采集权限。 */
  permission: SttAudioAccessPermission,
  /** 中文：全局 AuthorizationCenter 返回的结构化结果。 */
  result: AuthorizationCenterResult
): boolean => {
  if (result.resultCode === 'unsupported_platform') {
    const status =
      permission === 'microphone'
        ? result.globalMic?.status
        : permission === 'screen'
          ? result.screenCapture?.status
          : result.providerSpeech?.speechStatus;
    // 中文：平台不提供该原生授权车道时，交给实际浏览器/来源能力继续验证。
    return status === 'unavailable';
  }
  if (result.resultCode !== 'ok') {
    return false;
  }

  if (permission === 'screen' && result.screenCapture) {
    const snapshot = result.screenCapture;
    if (
      snapshot.source !== undefined ||
      typeof snapshot.capabilityAvailable === 'boolean'
    ) {
      // 中文：新契约必须同时匹配 STT 执行意图和来源能力结论。
      return (
        snapshot.source === 'system_audio' &&
        snapshot.capabilityAvailable === true
      );
    }
    if (snapshot.observation) {
      // 中文：兼容旧快照仅有 observation 的 STT 结果。
      return snapshot.observation.effectiveStatus === 'available';
    }
  }

  const status =
    permission === 'microphone'
      ? result.globalMic?.status
      : permission === 'speech'
        ? result.providerSpeech?.speechStatus
        : result.screenCapture?.status;
  return status === 'granted' || status === 'authorized';
};

const isRawAudioPermissionAuthorized = (
  /** 中文：本次权限检查对应的音频采集权限。 */
  permission: SttAudioAccessPermission,
  /** 中文：公共授权中心读取到的原始权限结果。 */
  result: AuthorizationCenterResult
): boolean => {
  if (result.resultCode === 'unsupported_platform') {
    const status =
      permission === 'microphone'
        ? result.globalMic?.status
        : permission === 'screen'
          ? result.screenCapture?.status
          : result.providerSpeech?.speechStatus;
    // 中文：平台没有独立原生车道时，实际采集准备仍是最终能力证明。
    return status === 'unavailable';
  }
  if (result.resultCode !== 'ok') {
    return false;
  }

  const status =
    permission === 'microphone'
      ? result.globalMic?.status
      : permission === 'screen'
        ? result.screenCapture?.status
        : result.providerSpeech?.speechStatus;
  return status === 'granted' || status === 'authorized';
};

const createPreparedCaptureUnavailableError = (
  /** 中文：真实采集准备失败的底层错误，用于保留诊断信息。 */
  cause: unknown
): AppError => ({
  code: 'retryable',
  /** 中文：原始屏幕权限已授权但实际系统音频来源没有建立成功。 */
  reason: 'capture_unavailable',
  message:
    cause instanceof Error
      ? cause.message
      : 'System audio capture is unavailable',
});

/** 中文：屏幕权限已授予但实际系统音频探针失败时，必须区分来源不可用和权限拒绝。 */
const isGrantedButUnavailableSource = (
  /** 中文：本次检查的音频权限类型。 */
  permission: SttAudioAccessPermission,
  /** 中文：公共授权中心返回的主动探针结果。 */
  result: AuthorizationCenterResult
): boolean => {
  if (permission !== 'screen' || !result.screenCapture) {
    return false;
  }

  const snapshot = result.screenCapture;
  if (
    snapshot.permissionGranted === true &&
    typeof snapshot.capabilityAvailable === 'boolean' &&
    snapshot.source !== undefined &&
    (snapshot.source !== 'system_audio' ||
      snapshot.capabilityAvailable === false)
  ) {
    // 中文：新契约明确发现当前 STT 来源不可用或来源身份不匹配。
    return true;
  }

  // 中文：兼容旧版本仅携带 observation 的主动探针结果，避免改变既有启动行为。
  return (
    snapshot.permissionGranted === undefined &&
    snapshot.capabilityAvailable === undefined &&
    snapshot.observation?.rawStatus === 'granted' &&
    snapshot.observation.effectiveStatus === 'unavailable'
  );
};

const createIpcAuthorizationAccess = (): SttAuthorizationAccess => ({
  detect: (
    /** 中文：通过既有公共 AuthorizationCenter IPC 读取权限。 */
    input: AuthorizationDetectInput
  ) => ipcRenderer.invoke(AUTHORIZATION_CENTER_IPC_CHANNELS.detect, input),
  authorize: (
    /** 中文：通过既有公共 AuthorizationCenter IPC 执行授权。 */
    input: AuthorizationAuthorizeInput
  ) => ipcRenderer.invoke(AUTHORIZATION_CENTER_IPC_CHANNELS.authorize, input),
});

const ensurePermission = async (
  /** 中文：本次音频采集需要检查的单项系统权限。 */
  permission: SttAudioAccessPermission,
  /** 中文：公共授权入口；测试可注入，生产由 Preload 装配根传入。 */
  authorization: SttAuthorizationAccess,
  /** 中文：用户手势边界已经开始的真实采集准备；仅系统音频权限使用。 */
  options: SttAudioAccessOptions
): Promise<void> => {
  const lane = permissionToAuthorizationLane[permission];
  const check = async (
    /** 中文：首轮可复用准备句柄，授权后必须切回主动来源探针。 */
    reusePreparedCapture = Boolean(options.preparedCapture)
  ): Promise<AuthorizationCenterResult> => {
    if (
      permission === 'screen' &&
      !reusePreparedCapture &&
      authorization.probe
    ) {
      return authorization.probe({
        lane: 'screen_capture',
        /** 中文：STT 屏幕权限实际服务于系统音频来源。 */
        source: 'system_audio',
      });
    }
    return authorization.detect({ lane });
  };

  const detected = await check();
  if (
    permission === 'screen' &&
    options.preparedCapture &&
    isRawAudioPermissionAuthorized(permission, detected)
  ) {
    try {
      // 中文：复用已启动的真实流，不再额外打开一次 getDisplayMedia 探针。
      await options.preparedCapture;
      return;
    } catch (error) {
      throw createPreparedCaptureUnavailableError(error);
    }
  }

  if (isAudioPermissionAuthorized(permission, detected)) {
    return;
  }

  if (isGrantedButUnavailableSource(permission, detected)) {
    const error: AppError = {
      code: 'retryable',
      /** 中文：不重复请求已经授予的屏幕权限，把失败交给来源恢复动作处理。 */
      reason: 'capture_unavailable',
      message: 'System audio capture is unavailable',
    };
    throw error;
  }

  const authorized = await authorization.authorize({ lane });
  const verified =
    permission === 'screen' && authorization.probe
      ? await check(false)
      : authorized;
  if (isAudioPermissionAuthorized(permission, verified)) {
    return;
  }

  const permissionDeniedReason =
    permission === 'microphone'
      ? 'mic_permission_denied'
      : permission === 'speech'
        ? 'speech_permission_denied'
        : 'screen_permission_denied';
  // 中文：沿用 macOS x64 语音授权的既有兼容语义，未决状态交给原生启动确认。
  if (
    permission === 'speech' &&
    process.arch === 'x64' &&
    authorized.providerSpeech?.speechStatus === 'not_determined'
  ) {
    return;
  }

  const error: AppError = {
    code: 'permission_denied',
    /** 中文：保留具体权限原因，供 Renderer fallback 和消息映射使用。 */
    reason: permissionDeniedReason,
    message: `${permission} permission denied`,
  };
  throw error;
};

/** 中文：按冻结 Service 的权限声明检查本次音频采集权限，不识别 Provider。 */
export const ensureAudioAccess = async (
  /** 中文：Service 权限声明、采集策略和设备配置。 */
  input: SttAudioAccessRequirement,
  /** 中文：生产传入全局授权 API，未传入时保留底层桥接的测试入口。 */
  authorization: SttAuthorizationAccess = createIpcAuthorizationAccess(),
  /** 中文：可复用启动手势已触发的真实采集，避免系统音频重复探针。 */
  options: SttAudioAccessOptions = {}
): Promise<void> => {
  const permissions = resolveSttAudioAccessPermissions(input);
  for (const permission of permissions) {
    await ensurePermission(permission, authorization, options);
  }
};

export const startMacosListening = async (input: MacosSttStartInput) => {
  try {
    // 中文：权限申请由公共 STT API 在进入 Adapter 前完成；这里仅启动原生会话。
    await ipcRenderer.invoke(STT_IPC_CHANNELS.start, input);
  } catch (error) {
    if (typeof error === 'object' && error !== null) {
      const maybeCode = (error as { code?: unknown }).code;
      const maybeMessage =
        typeof (error as { message?: unknown }).message === 'string'
          ? (error as { message: string }).message
          : undefined;
      if (typeof maybeCode === 'string') {
        throw { code: maybeCode, message: maybeMessage } as AppError;
      }
      const maybeMessageStr = (error as { message?: unknown }).message;
      if (typeof maybeMessageStr === 'string') {
        if (maybeMessageStr.includes('permission_denied')) {
          throw {
            code: 'permission_denied',
            message: maybeMessageStr,
          } as AppError;
        }
        if (maybeMessageStr.includes('provider_not_configured')) {
          throw {
            code: 'provider_not_configured',
            message: maybeMessageStr,
          } as AppError;
        }
        if (maybeMessageStr.includes('retryable')) {
          throw {
            code: 'retryable',
            message: maybeMessageStr,
          } as AppError;
        }
      }
    }

    throw error;
  }
};

/** 中文：把公共音频来源产生的统一片段发送给当前 macOS Speech 会话。 */
export const sendMacosAudio = async (
  /** 中文：当前冻结会话对应的统一音频片段。 */
  input: SttAudioInput
): Promise<void> => {
  await ipcRenderer.invoke(STT_IPC_CHANNELS.sendAudio, input);
};

/** 中文：把 macOS 原生 IPC 事件转换为本地 Provider 的统一会话事件端口。 */
export const subscribeMacosSttSessionEvents = (
  /** 中文：接收带完整会话身份和分段身份的归一化事件。 */
  listener: (event: SttLocalProviderSessionEvent) => void
): (() => void) => {
  const handleTranscript = (
    /** 中文：Electron IPC 事件对象不参与业务传递。 */
    _event: unknown,
    /** 中文：Main 进程发送的 macOS 原生文本事件封装。 */
    envelope: MacosNativeTranscriptEnvelope
  ) => {
    const transcript = envelope.event;
    listener({
      /** 中文：原生 partial/final 直接映射为统一 Provider 事件阶段。 */
      phase: transcript.kind,
      /** 中文：交付当前原生分段文本。 */
      text: transcript.text,
      /** 中文：沿用原生事件携带的完整公共会话身份。 */
      context: envelope.context,
      /** 中文：把原生分段编号绑定到公共会话 ID，隔离原生内部会话 ID。 */
      segmentIdentity: {
        sessionId: envelope.context.sessionId,
        segmentId: transcript.segmentId,
        revision: transcript.revision,
      },
      /** 中文：保留原生事件供公共诊断使用，不参与业务分派。 */
      raw: transcript,
    });
  };
  const handleError = (
    /** 中文：Electron IPC 事件对象不参与业务传递。 */
    _event: unknown,
    /** 中文：Main 进程发送的 macOS 原生错误封装。 */
    envelope: MacosNativeErrorEnvelope
  ) => {
    listener({
      /** 中文：原生错误进入公共失败终态。 */
      phase: 'failed',
      /** 中文：失败事件没有可交付文本。 */
      text: '',
      /** 中文：错误必须关联到产生它的公共会话。 */
      context: envelope.context,
      /** 中文：保留结构化应用错误，交给公共执行器映射。 */
      error: envelope.error,
      /** 中文：保留原生错误供公共诊断使用。 */
      raw: envelope.error,
    });
  };

  ipcRenderer.on(STT_IPC_CHANNELS.macosTranscript, handleTranscript);
  ipcRenderer.on(STT_IPC_CHANNELS.error, handleError);
  return () => {
    ipcRenderer.removeListener(
      STT_IPC_CHANNELS.macosTranscript,
      handleTranscript
    );
    ipcRenderer.removeListener(STT_IPC_CHANNELS.error, handleError);
  };
};

export const stopMacosListening =
  async (): Promise<MacosNativeTranscriptEvent | null> =>
    ipcRenderer.invoke(STT_IPC_CHANNELS.stop);

/** 中文：委托 Main 使用 macOS Speech URL 协议转写已关闭音频文件。 */
export const transcribeMacosFile = async (
  /** 中文：文件路径、冻结语言和稳定请求 ID。 */
  input: Pick<SttFileTranscriptionRequest, 'requestId' | 'storageRef' | 'language'>
): Promise<SttFileTranscriptionResult> =>
  ipcRenderer.invoke(STT_IPC_CHANNELS.transcribeFile, input);

/** 中文：按稳定请求 ID真正取消 Main 中的 macOS 文件识别。 */
export const cancelMacosFileTranscription = (
  /** 中文：需要取消的保存音频请求 ID。 */
  requestId: string
): void => {
  void ipcRenderer.invoke(STT_IPC_CHANNELS.cancelFileTranscription, requestId);
};

/** 中文：立即取消 macOS 原生识别，不等待停止阶段的最终文本。 */
export const cancelMacosListening = async (): Promise<void> => {
  await ipcRenderer.invoke(STT_IPC_CHANNELS.cancel);
};

/** 中文：在发送边界原子退休当前 macOS 识别段，保持 Speech 监听。 */
export const rotateMacosTranscriptSegmentAtSend =
  async (): Promise<SttTranscriptBoundary | null> =>
    ipcRenderer.invoke(STT_IPC_CHANNELS.rotateTranscriptSegmentAtSend);

export const updateMacosConfig = async (config: SttListenConfig) => {
  await ipcRenderer.invoke(STT_IPC_CHANNELS.updateConfig, config);
};

export const listMacosDevices = async (): Promise<SttInputDevice[]> => {
  return ipcRenderer.invoke(STT_IPC_CHANNELS.listDevices);
};
