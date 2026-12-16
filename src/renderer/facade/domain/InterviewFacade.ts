// Facade adapters defining the renderer boundary to STT and AI services.
import type {
  AiCancelOptions,
  AiCancelReason,
  AiProviderTransportResult,
  AiRequestTimingPolicy,
  AiTaskStreamEvent,
  AiTaskStreamSession,
  AiTextTaskInput,
} from 'lib/ai/types';
import type { AiTokenTelemetryUpdate } from 'preload/ai/request/aiTokenTelemetryStore';
import type { CapturedAudioSegmentInput } from 'renderer/application/domain/replay/audioBindings';
import type { AppError } from 'shared/appError';
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import type {
  SttFileTranscriptionRequest,
  SttFileTranscriptionSession,
} from 'shared/stt/fileTranscription';
import type {
  SttEventContext,
  SttEventSubscriptionSession,
  SttListenConfig,
  SttStreamingEvent,
  SttTranscriptBoundary,
} from 'shared/stt/types';

/** STT Stop 的兼容结果；旧 provider 可不返回片段，新 provider 可返回 remote 尾段。 */
// biome-ignore lint/suspicious/noConfusingVoidType: void 用于兼容既有 Promise<void> provider 端口。
export type SttStopResult = CapturedAudioSegmentInput | null | void;

/** 中文：单次文本 AI 请求的公共运行选项，不改变业务输入或结果契约。 */
export type AiTaskRequestOptions = {
  /** 中文：接收当前请求的 Preload Token 更新；只读不计算。 */
  onTokenTelemetryChange?: (update: AiTokenTelemetryUpdate) => void;
  /** 中文：请求开始时冻结的公共生命周期计时策略。 */
  timingPolicy?: AiRequestTimingPolicy;
};

export interface SttServiceFacade {
  /** 中文：使用设置/恢复边界已解析的冻结路由启动一次 STT 会话。 */
  startListeningWithRoute(
    /** 中文：本次会话固定使用的 STT 能力路由。 */
    route: SttCapabilityRoute,
    /** 中文：本次会话的音频、VAD 和 Provider 参数。 */
    config?: SttListenConfig
  ): Promise<void>;
  /** 停止 STT，并返回停止前封存的 remote 音频尾段。 */
  stopListening(): Promise<SttStopResult>;
  /** 中文：在发送边界原子退休当前识别分段，保持底层会话监听。 */
  rotateTranscriptSegmentAtSend?: () => Promise<SttTranscriptBoundary | null>;
  /** 中文：实时会话安全收尾当前问题，返回确认后的尾音文本。 */
  finalizeCurrentTurn?: () => Promise<
    import('shared/stt/types').SttFinalizedTurn
  >;
  /** 中文：活动会话是否支持安全的轮次收尾。 */
  canFinalizeCurrentTurn?: () => boolean;
  /** 封存当前 remote 音频段并立即继续捕获下一段。 */
  finalizeRemoteAudioSegment?(): Promise<CapturedAudioSegmentInput | null>;
  /** 转写一个已关闭的绑定音频文件，并返回可取消 session。 */
  transcribeBoundAudio?(
    /** 文件路径、冻结 provider 和稳定请求 ID。 */
    input: SttFileTranscriptionRequest
  ): SttFileTranscriptionSession;
  commitWindowNow?(): Promise<string | undefined>;
  clearWindowNow?(): Promise<void>;
  previewWindowAudio?(input?: {
    mode?: 'play' | 'pause';
    startSeconds?: number;
  }): Promise<void>;
  debugRefineWindowNow?(): Promise<void>;
  updateConfig(config: SttListenConfig): Promise<void>;
  /** 中文：接收公共音频证据失败；不停止 STT 或改变 Provider 计费生命周期。 */
  onAudioEvidenceError?: (
    /** 中文：已经归一化的公共音频证据错误。 */
    listener: (
      error: AppError,
      /** 中文：产生证据失败的活动 STT 会话身份。 */
      context?: SttEventContext
    ) => void
  ) => () => void;
}

/** 中文：Renderer 事件订阅边界；底层 STT Provider 执行在 Preload 公共链路完成。 */
export interface SttEventSubscriptionFacade {
  subscribe(
    /** 中文：接收当前冻结 STT 会话的归一化增量事件。 */
    onEvent: (event: SttStreamingEvent) => void,
    /** 中文：设置层在启动边界冻结的路由；订阅层不读取设置 Store。 */
    route: SttCapabilityRoute
  ): SttEventSubscriptionSession;
}

export interface AiServiceFacade {
  /** 等待一次统一文本任务并返回未解析的 Provider transport 结果。 */
  executeAiTask?: (
    /** 当前任务已经组装完成的输入。 */
    input: AiTextTaskInput,
    /** 中文：可选的当前请求 Token 观察配置。 */
    options?: AiTaskRequestOptions
  ) => Promise<AiProviderTransportResult>;
  /** 以流式模式执行统一任务并接收原始文本增量。 */
  streamAiTask?: (
    /** 当前任务已经组装完成的输入。 */
    input: AiTextTaskInput,
    /** 接收原始文本增量和生命周期事件。 */
    onEvent: (event: AiTaskStreamEvent) => void,
    /** 中文：可选的当前请求 Token 观察配置。 */
    options?: AiTaskRequestOptions
  ) => AiTaskStreamSession;
  cancelAiTask?: (reason?: AiCancelReason, options?: AiCancelOptions) => void;
}

/**
 * Thin adapter that forwards STT calls to the underlying implementation.
 */
export class SttServiceFacadeAdapter implements SttServiceFacade {
  private readonly port: SttServiceFacade;

  constructor(port: SttServiceFacade) {
    this.port = port;
  }

  public startListeningWithRoute(
    /** 中文：本次会话固定使用的 STT 能力路由。 */
    route: SttCapabilityRoute,
    /** 中文：本次会话的音频、VAD 和 Provider 参数。 */
    config?: SttListenConfig
  ): Promise<void> {
    return this.port.startListeningWithRoute(route, config);
  }

  public stopListening(): Promise<SttStopResult> {
    return this.port.stopListening();
  }

  public rotateTranscriptSegmentAtSend(): Promise<SttTranscriptBoundary | null> {
    return this.port.rotateTranscriptSegmentAtSend?.() ?? Promise.resolve(null);
  }

  public finalizeCurrentTurn(): Promise<
    import('shared/stt/types').SttFinalizedTurn
  > {
    return (
      this.port.finalizeCurrentTurn?.() ??
      Promise.reject({
        code: 'provider_not_configured',
        reason: 'stt_turn_finalization_unsupported',
      })
    );
  }

  /** 中文：使用活动路由的能力，而非界面所选候选项。 */
  public canFinalizeCurrentTurn(): boolean {
    return this.port.canFinalizeCurrentTurn?.() === true;
  }

  public finalizeRemoteAudioSegment(): Promise<CapturedAudioSegmentInput | null> {
    return this.port.finalizeRemoteAudioSegment?.() ?? Promise.resolve(null);
  }

  public transcribeBoundAudio(
    /** 文件路径、冻结 provider 和稳定请求 ID。 */
    input: SttFileTranscriptionRequest
  ): SttFileTranscriptionSession {
    return (
      this.port.transcribeBoundAudio?.(input) ?? {
        result: Promise.reject({ code: 'provider_not_configured' }),
        cancel: () => {},
      }
    );
  }

  public commitWindowNow(): Promise<string | undefined> {
    if (!this.port.commitWindowNow) {
      return Promise.resolve(undefined);
    }
    return this.port.commitWindowNow();
  }

  public clearWindowNow(): Promise<void> {
    if (!this.port.clearWindowNow) {
      return Promise.resolve();
    }
    return this.port.clearWindowNow();
  }

  public previewWindowAudio(input?: {
    mode?: 'play' | 'pause';
    startSeconds?: number;
  }): Promise<void> {
    if (!this.port.previewWindowAudio) {
      return Promise.resolve();
    }
    return this.port.previewWindowAudio(input);
  }

  public debugRefineWindowNow(): Promise<void> {
    if (!this.port.debugRefineWindowNow) {
      return Promise.resolve();
    }
    return this.port.debugRefineWindowNow();
  }

  public updateConfig(config: SttListenConfig): Promise<void> {
    return this.port.updateConfig(config);
  }

  public onAudioEvidenceError(
    /** 中文：接收已经归一化的公共音频证据错误。 */
    listener: (
      error: AppError,
      /** 中文：产生证据失败的活动 STT 会话身份。 */
      context?: SttEventContext
    ) => void
  ): () => void {
    return this.port.onAudioEvidenceError?.(listener) ?? (() => undefined);
  }
}

/**
 * Thin adapter that forwards AI calls to the underlying implementation.
 */
export class AiServiceFacadeAdapter implements AiServiceFacade {
  private readonly port: AiServiceFacade;

  constructor(port: AiServiceFacade) {
    this.port = port;
  }

  public executeAiTask(
    /** 当前任务已经组装完成的输入。 */
    input: AiTextTaskInput,
    /** 中文：可选的当前请求 Token 观察配置。 */
    options?: AiTaskRequestOptions
  ): Promise<AiProviderTransportResult> {
    if (!this.port.executeAiTask) {
      return Promise.reject({ code: 'provider_not_configured' });
    }
    return options
      ? this.port.executeAiTask(input, options)
      : this.port.executeAiTask(input);
  }

  public streamAiTask(
    /** 当前任务已经组装完成的输入。 */
    input: AiTextTaskInput,
    /** 接收原始文本增量和生命周期事件。 */
    onEvent: (event: AiTaskStreamEvent) => void,
    /** 中文：可选的当前请求 Token 观察配置。 */
    options?: AiTaskRequestOptions
  ): AiTaskStreamSession {
    if (!this.port.streamAiTask) {
      throw { code: 'provider_not_configured' };
    }
    const session = options
      ? this.port.streamAiTask(input, onEvent, options)
      : this.port.streamAiTask(input, onEvent);
    return {
      cancelMode: session.cancelMode ?? 'hard',
      cancel: () => session.cancel(),
      unsubscribe: () => session.unsubscribe(),
    };
  }

  public cancelAiTask(
    reason?: AiCancelReason,
    options?: AiCancelOptions
  ): void {
    this.port.cancelAiTask?.(reason, options);
  }
}
