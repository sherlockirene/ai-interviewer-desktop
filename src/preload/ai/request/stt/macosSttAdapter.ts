import { preloadLogger } from 'preload/logger';
import type { MacosNativeTranscriptEvent } from 'shared/stt/macosNativeTranscriptEvent';
import {
  buildMacosSttDiagnosticMeta,
  createMacosSttDiagnosticSession,
  isMacosSttDiagnosticEnabled,
} from 'shared/stt/macosSttDiagnostic';
import type { SttSessionEventContext } from 'shared/stt/types';
import type {
  SttAudioInput,
  SttInputDevice,
  SttListenConfig,
} from 'shared/stt/types';
import type {
  SttFileTranscriptionRequest,
  SttFileTranscriptionResult,
} from 'shared/stt/fileTranscription';
import { createMacosTranscriptProjection } from './macosTranscriptProjection';
import {
  createSttExecutionRoute,
  type SttExecutionRoute,
} from './sttExecutionTypes';
import type {
  SttLocalProviderSessionEvent,
  SttLocalSessionBinding,
  SttLocalSessionEventProjector,
} from './sttProviderAdapter';

import {
  cancelMacosListening,
  listMacosDevices,
  rotateMacosTranscriptSegmentAtSend,
  startMacosListening,
  sendMacosAudio,
  stopMacosListening,
  subscribeMacosSttSessionEvents,
  updateMacosConfig,
  transcribeMacosFile,
  cancelMacosFileTranscription,
} from 'preload/stt/api/sttIpcBridge';
import type { SttStoredAudioProviderAdapter } from './sttProviderAdapter';

/** macOS 原生 STT 适配器；只负责 local 路由校验和原生 IPC 协议转换。 */
export type MacosSttAdapter = {
  /** 中文：使用设置层冻结的 local 路由启动原生连续识别。 */
  startListening: (
    /** 中文：本次会话固定的 macOS local 路由。 */
    route: SttExecutionRoute,
    /** 中文：本次会话固定的语言、设备和自动提交配置。 */
    config: SttListenConfig | undefined,
    /** 中文：原生事件必须携带的公共 STT 会话身份。 */
    context: SttSessionEventContext
  ) => Promise<void>;
  /** 中文：把公共采集层产生的统一音频片段发送给原生 Speech。 */
  sendAudio: (
    /** 中文：当前冻结会话对应的统一 WAV/PCM 音频片段。 */
    input: SttAudioInput
  ) => Promise<void>;
  /** 中文：订阅原生事件并转换为统一本地 Provider 会话事件。 */
  onEvent: (
    /** 中文：接收带公共会话身份的归一化本地事件。 */
    listener: (event: SttLocalProviderSessionEvent) => void
  ) => () => void;
  /** 中文：正常结束原生识别，并接收停止阶段确认的最终事件。 */
  stopListening: () => Promise<MacosNativeTranscriptEvent | null>;
  /** 中文：立即取消原生识别，不等待最终文本。 */
  cancelListening: () => Promise<void>;
  /** 中文：在发送边界原子退休当前识别分段，保持 Speech task 监听。 */
  rotateTranscriptSegmentAtSend: () => Promise<
    import('shared/stt/types').SttTranscriptBoundary | null
  >;
  /** 中文：只更新原生识别允许热更新的配置。 */
  updateConfig: (config: SttListenConfig) => Promise<void>;
  /** 中文：读取 macOS 可用的输入设备。 */
  listInputDevices: () => Promise<SttInputDevice[]>;
  /** 中文：使用 macOS 原生 URL 协议转写已关闭音频文件。 */
  transcribeFile: (
    /** 中文：保存音频请求的稳定身份、路径、语言和冻结路由。 */
    input: SttFileTranscriptionRequest<string>
  ) => Promise<SttFileTranscriptionResult>;
  /** 中文：按稳定请求 ID取消 macOS 原生文件识别。 */
  cancelFileTranscription: (requestId: string) => void;
};

const invalidRouteError = () => ({
  code: 'provider_not_configured' as const,
  reason: 'invalid_macos_stt_route' as const,
});

const assertLocalMacosRoute = (route: SttExecutionRoute): void => {
  if (
    route.domain !== 'stt' ||
    route.providerId !== 'macos' ||
    route.source !== 'local'
  ) {
    throw invalidRouteError();
  }
};

const isMacosTranscriptEvent = (
  /** 中文：待投影的 Provider 原生事件元数据。 */
  raw: unknown
): raw is MacosNativeTranscriptEvent => {
  if (!raw || typeof raw !== 'object') {
    return false;
  }
  const event = raw as Partial<MacosNativeTranscriptEvent>;
  return (
    typeof event.sessionId === 'string' &&
    typeof event.segmentId === 'number' &&
    typeof event.revision === 'number' &&
    (event.kind === 'partial' || event.kind === 'final') &&
    typeof event.text === 'string'
  );
};

/**
 * 中文：把 macOS 累计改写事件投影为公共 STT 事件。
 *
 * 投影属于 Provider Adapter 边界，公共执行器只接收已经完成分段、去重
 * 和文本语义转换的事件；Renderer 不再识别 macOS 原生协议。
 */
export const createMacosSttSessionEventProjector =
  (): SttLocalSessionEventProjector => {
    const projection = createMacosTranscriptProjection();
    let publicSessionId: string | null = null;
    let diagnosticSessionKey: string | null = null;
    let diagnosticSession: ReturnType<
      typeof createMacosSttDiagnosticSession
    > | null = null;
    let eventSeq = 0;
    let lastSource = '';
    const diagnosticEnabled = isMacosSttDiagnosticEnabled();

    return event => {
      const raw = event.raw;
      if (!isMacosTranscriptEvent(raw)) {
        return event;
      }

      if (publicSessionId !== event.context.sessionId) {
        projection.reset();
        publicSessionId = event.context.sessionId;
      }
      const nextDiagnosticSessionKey = `${event.context.sessionId}:${raw.sessionId}`;
      if (diagnosticSessionKey !== nextDiagnosticSessionKey) {
        diagnosticSessionKey = nextDiagnosticSessionKey;
        diagnosticSession = diagnosticEnabled
          ? createMacosSttDiagnosticSession(event.context.sessionId)
          : null;
        eventSeq = 0;
        lastSource = '';
      }

      eventSeq += 1;
      const diagnosticInput = {
        sessionId: event.context.sessionId,
        eventSeq,
        kind: raw.kind,
        text: raw.text,
        baseline: lastSource,
      } as const;
      if (diagnosticEnabled) {
        preloadLogger.debug(
          '[stt:macos:diag] native-received',
          buildMacosSttDiagnosticMeta(diagnosticInput)
        );
      }

      const result = projection.apply(raw);
      const outputText =
        result.decision === 'commit_final'
          ? result.finalText
          : result.provisionalText;
      if (diagnosticEnabled) {
        preloadLogger.debug(
          '[stt:macos:diag] normalized',
          buildMacosSttDiagnosticMeta({
            ...diagnosticInput,
            decision: result.decision,
            outputText,
          })
        );
        if (result.decision === 'commit_final' && result.finalText) {
          diagnosticSession?.recordOutput(result.finalText, eventSeq);
        }
      }
      lastSource = raw.text;

      if (result.decision === 'replace_partial') {
        return {
          ...event,
          phase: 'partial',
          text: result.provisionalText,
          /** 中文：macOS 临时文本是累计改写快照，公共层必须替换而非追加。 */
          textMode: 'replace',
          /** 中文：公共层使用稳定分段身份，不识别 macOS 原生事件类型。 */
          segmentIdentity: {
            sessionId:
              event.segmentIdentity?.sessionId ?? event.context.sessionId,
            segmentId: raw.segmentId,
            revision: raw.revision,
          },
        };
      }
      if (result.decision === 'commit_final') {
        return {
          ...event,
          phase: 'final',
          text: result.finalText,
          /** 中文：最终分段身份用于公共层去重和业务边界提交。 */
          segmentIdentity: {
            sessionId:
              event.segmentIdentity?.sessionId ?? event.context.sessionId,
            segmentId: raw.segmentId,
            revision: raw.revision,
          },
        };
      }
      return null;
    };
  };

/** 创建 macOS local STT 适配器；不读取设置、不参与云端计费。 */
export const createMacosSttAdapter = (): MacosSttAdapter => ({
  startListening: async (route, config, context) => {
    assertLocalMacosRoute(route);
    await startMacosListening({ config, context });
  },
  sendAudio: sendMacosAudio,
  onEvent: subscribeMacosSttSessionEvents,
  stopListening: stopMacosListening,
  cancelListening: cancelMacosListening,
  rotateTranscriptSegmentAtSend: rotateMacosTranscriptSegmentAtSend,
  updateConfig: updateMacosConfig,
  listInputDevices: listMacosDevices,
  transcribeFile: async input => {
    assertLocalMacosRoute(createSttExecutionRoute(input.route));
    return transcribeMacosFile({
      requestId: input.requestId,
      storageRef: input.storageRef,
      ...(input.language ? { language: input.language } : {}),
    });
  },
  cancelFileTranscription: cancelMacosFileTranscription,
});

/** 中文：把 macOS 已关闭音频文件协议接入公共保存音频交付边界。 */
export const createMacosSttStoredAudioProviderAdapter = (
  /** 中文：已装配的 macOS 原生 IPC 适配器。 */
  adapter: MacosSttAdapter = createMacosSttAdapter()
): SttStoredAudioProviderAdapter => ({
  /** 中文：文件协议适配器只负责 macOS Provider 身份。 */
  providerId: 'macos',
  /** 中文：公共文件请求在这里翻译为 macOS 原生 URL 识别协议。 */
  transcribe: async ({ request }) => {
    const result = await adapter.transcribeFile(request);
    return {
      /** 中文：保存音频文件转写结果进入公共 Provider 结果信封。 */
      value: result,
      /** 中文：macOS 原生请求 ID 可直接作为公共 Provider 请求 ID。 */
      providerRequestId: result.requestId,
      /** 中文：原生请求成功返回即完成公共成功终态。 */
      finishReason: 'succeeded',
    };
  },
  /** 中文：公共取消作用域按稳定请求 ID下传到 Main/native。 */
  cancel: requestId => adapter.cancelFileTranscription(requestId),
});

/** 中文：把 macOS 长时会话注册到公共 Registry，隐藏底层 IPC 方法形状。 */
export const createMacosSttSessionProviderAdapter = (
  /** 中文：已经装配好的 macOS 原生协议适配器。 */
  adapter: MacosSttAdapter = createMacosSttAdapter()
): SttLocalSessionBinding => {
  let activeContext: SttSessionEventContext | null = null;
  return {
    adapter: {
      /** 中文：通用本地会话端口只负责启动、订阅和停止生命周期。 */
      providerId: 'macos',
      startListening: async ({ route, config, context }) => {
        activeContext = context;
        await adapter.startListening(route, config, context);
      },
      /** 中文：公共 STT 运行时通过此端口推送外部采集音频。 */
      sendAudio: input => adapter.sendAudio(input),
      onEvent: listener => adapter.onEvent(listener),
      stop: async () => {
        const finalEvent = await adapter.stopListening();
        if (!finalEvent || !activeContext) {
          return;
        }
        return {
          events: [
            {
              /** 中文：原生 stop 返回的最终事件重新走公共本地事件链。 */
              phase: 'final' as const,
              text: finalEvent.text,
              context: activeContext,
              segmentIdentity: {
                sessionId: activeContext.sessionId,
                segmentId: finalEvent.segmentId,
                revision: finalEvent.revision,
              },
              raw: finalEvent,
            },
          ],
        };
      },
      cancel: () => adapter.cancelListening(),
    },
    /** 中文：macOS 累计改写只在 Adapter 边界投影，Renderer 不再按 Provider 分支。 */
    eventProjector: createMacosSttSessionEventProjector(),
    extensions: {
      /** 中文：macOS 扩展负责发送边界的原生识别分段退休。 */
      rotateTranscriptSegmentAtSend: () =>
        adapter.rotateTranscriptSegmentAtSend(),
      /** 中文：macOS 扩展负责原生识别配置热更新。 */
      updateConfig: config => adapter.updateConfig(config),
      /** 中文：macOS 扩展负责读取原生输入设备。 */
      listInputDevices: () => adapter.listInputDevices(),
    },
  };
};
