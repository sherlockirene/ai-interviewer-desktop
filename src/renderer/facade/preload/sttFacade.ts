import type { CapturedAudioSegmentInput } from 'renderer/application/domain/replay/audioBindings';
import type { AppError } from 'shared/appError';
// STT facade backed by preload bridge APIs.
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import type {
  SttFileTranscriptionRequest,
  SttFileTranscriptionSession,
} from 'shared/stt/fileTranscription';
import type {
  SttEventContext,
  SttListenConfig,
  SttTranscriptBoundary,
} from 'shared/stt/types';

import type {
  SttServiceFacade,
  SttStopResult,
} from '../domain/InterviewFacade';

import {
  createProviderNotConfiguredError,
  getAppSttApi,
} from './calls/preloadInterviewFacade.calls';
import { buildPreloadSttListenConfig } from './payloads/preloadInterviewFacade.payloads';
import {
  type SttSessionRouteContext,
  type SttSessionRouteSnapshot,
  isSameSttCapabilityRoute,
} from './sttSessionRouteContext';

export class PreloadSttFacade implements SttServiceFacade {
  private readonly getSelectedDeviceId?: () => string | null;
  private readonly sessionRouteContext?: SttSessionRouteContext;
  private activeSessionGeneration?: number;
  /** 中文：当前启动请求已经传递给 Preload 的完整会话身份。 */
  private activeSessionSnapshot?: SttSessionRouteSnapshot;

  constructor(
    getSelectedDeviceId?: () => string | null,
    sessionRouteContext?: SttSessionRouteContext
  ) {
    this.getSelectedDeviceId = getSelectedDeviceId;
    this.sessionRouteContext = sessionRouteContext;
  }

  private beginSessionRoute(route: SttCapabilityRoute): void {
    const current = this.sessionRouteContext?.current();
    if (current) {
      if (!isSameSttCapabilityRoute(current.route, route)) {
        throw {
          code: 'conflict',
          reason: 'stt_route_mismatch',
        };
      }
      this.activeSessionSnapshot = current;
      this.activeSessionGeneration = current.generation;
      return;
    }
    const snapshot = this.sessionRouteContext?.begin(route);
    this.activeSessionSnapshot = snapshot;
    this.activeSessionGeneration = snapshot?.generation;
  }

  private endSessionRoute(): void {
    if (this.activeSessionGeneration === undefined) {
      return;
    }
    this.sessionRouteContext?.end(this.activeSessionGeneration);
    this.activeSessionGeneration = undefined;
    this.activeSessionSnapshot = undefined;
  }

  private assertStartAvailable(): void {
    if (this.activeSessionGeneration !== undefined) {
      throw {
        code: 'conflict',
        reason: 'stt_start_already_active',
      };
    }
  }

  /** 中文：使用调用方已经冻结的路由原子启动一次 STT 会话。 */
  public async startListeningWithRoute(
    /** 中文：本次启动使用的冻结路由和业务配置。 */
    route: SttCapabilityRoute,
    config?: SttListenConfig
  ): Promise<void> {
    const sttApi = getAppSttApi();
    if (!sttApi?.startListeningWithRoute) {
      throw createProviderNotConfiguredError();
    }
    this.assertStartAvailable();
    this.beginSessionRoute(route);
    const selectedDeviceId = this.getSelectedDeviceId?.() ?? null;
    const { mergedConfig, shouldSendConfig } = buildPreloadSttListenConfig({
      baseConfig: config,
      selectedDeviceId,
      /** 中文：沿用设置边界冻结的音频来源，避免旧配置重新决定输入。 */
      routeAudioSource: route.audioSource,
    });
    try {
      const result = await sttApi.startListeningWithRoute({
        route,
        ...(this.activeSessionGeneration !== undefined
          ? { sessionGeneration: this.activeSessionGeneration }
          : {}),
        ...(this.activeSessionSnapshot
          ? {
              /** 中文：沿用会话边界生成的跨进程唯一身份。 */
              sessionId: this.activeSessionSnapshot.sessionId,
              /** 中文：沿用会话边界生成的并发隔离作用域。 */
              scopeKey: this.activeSessionSnapshot.scopeKey,
            }
          : {}),
        ...(shouldSendConfig ? { config: mergedConfig } : {}),
      });
      if (result?.status === 'cancelled') {
        // 在 Renderer 本地恢复取消语义，不依赖跨 contextBridge 的异常属性。
        const cancellation = new Error('STT start cancelled');
        cancellation.name = 'AbortError';
        throw cancellation;
      }
    } catch (error) {
      this.endSessionRoute();
      throw error;
    }
  }

  public async stopListening(): Promise<SttStopResult> {
    const sttApi = getAppSttApi();
    if (!sttApi?.stopListening) {
      throw createProviderNotConfiguredError();
    }
    try {
      return await sttApi.stopListening();
    } finally {
      this.endSessionRoute();
    }
  }

  /** 中文：只接收当前活动会话的公共证据失败，丢弃迟到旧会话事件。 */
  public onAudioEvidenceError(
    /** 中文：处理当前 STT 会话公共音频证据错误的业务监听器。 */
    listener: (
      error: AppError,
      /** 中文：产生错误的 STT 会话身份。 */
      context?: SttEventContext
    ) => void
  ): () => void {
    const sttApi = getAppSttApi();
    if (!sttApi?.onAudioEvidenceError) {
      return () => undefined;
    }
    return sttApi.onAudioEvidenceError((error, context) => {
      const current = this.sessionRouteContext?.current();
      if (!current || !context) {
        return;
      }
      if (
        current.generation !== context.sessionGeneration ||
        current.scopeKey !== context.scopeKey ||
        current.sessionId !== context.sessionId
      ) {
        return;
      }
      listener(error, context);
    });
  }

  public async finalizeRemoteAudioSegment(): Promise<CapturedAudioSegmentInput | null> {
    const sttApi = getAppSttApi();
    if (!sttApi?.finalizeRemoteAudioSegment) {
      return null;
    }
    return sttApi.finalizeRemoteAudioSegment();
  }

  /** 中文：在发送边界原子退休当前 macOS 识别段，保持底层监听。 */
  public async rotateTranscriptSegmentAtSend(): Promise<SttTranscriptBoundary | null> {
    const sttApi = getAppSttApi();
    return sttApi?.rotateTranscriptSegmentAtSend?.() ?? null;
  }

  /** 中文：通过 Preload 收尾活动实时会话，不猜测 Provider 能力。 */
  public async finalizeCurrentTurn(): Promise<
    import('shared/stt/types').SttFinalizedTurn
  > {
    const sttApi = getAppSttApi();
    if (!sttApi?.finalizeCurrentTurn)
      throw {
        code: 'provider_not_configured',
        reason: 'stt_turn_finalization_unsupported',
      };
    return sttApi.finalizeCurrentTurn();
  }

  /** 中文：透传活动会话的收尾能力，缺少旧接口时保守返回 false。 */
  public canFinalizeCurrentTurn(): boolean {
    return getAppSttApi()?.canFinalizeCurrentTurn?.() === true;
  }

  public transcribeBoundAudio(
    /** 文件路径、冻结 provider 和稳定请求 ID。 */
    input: SttFileTranscriptionRequest
  ): SttFileTranscriptionSession {
    const sttApi = getAppSttApi();
    if (
      !sttApi?.transcribeBoundAudio ||
      !sttApi.cancelBoundAudioTranscription
    ) {
      return {
        result: Promise.reject(createProviderNotConfiguredError()),
        cancel: () => {},
      };
    }
    // 中文：文件任务必须由业务边界显式交付冻结路由；Facade 不再读取设置。
    const selectedRoute = input.route;
    if (!selectedRoute) {
      return {
        result: Promise.reject(createProviderNotConfiguredError()),
        cancel: () => {},
      };
    }
    const frozenInput = {
      ...input,
      route: selectedRoute,
    };
    return {
      result: sttApi.transcribeBoundAudio(frozenInput),
      cancel: () => sttApi.cancelBoundAudioTranscription?.(input.requestId),
    };
  }

  public async commitWindowNow(): Promise<string | undefined> {
    const sttApi = getAppSttApi();
    if (!sttApi?.commitWindowNow) {
      throw createProviderNotConfiguredError();
    }
    return sttApi.commitWindowNow();
  }

  public async clearWindowNow(): Promise<void> {
    const sttApi = getAppSttApi();
    if (!sttApi?.clearWindowNow) {
      throw createProviderNotConfiguredError();
    }
    await sttApi.clearWindowNow();
  }

  public async previewWindowAudio(input?: {
    mode?: 'play' | 'pause';
    startSeconds?: number;
  }): Promise<void> {
    const sttApi = getAppSttApi();
    if (!sttApi?.previewWindowAudio) {
      throw createProviderNotConfiguredError();
    }
    await sttApi.previewWindowAudio(input);
  }

  public async debugRefineWindowNow(): Promise<void> {
    const sttApi = getAppSttApi();
    if (!sttApi?.debugRefineWindowNow) {
      throw createProviderNotConfiguredError();
    }
    await sttApi.debugRefineWindowNow();
  }

  public async updateConfig(config: SttListenConfig): Promise<void> {
    const sttApi = getAppSttApi();
    if (!sttApi?.updateConfig) {
      return;
    }
    await sttApi.updateConfig(config);
  }
}
