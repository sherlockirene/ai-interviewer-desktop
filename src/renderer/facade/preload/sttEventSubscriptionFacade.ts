// Streaming STT facade backed by the preload event bridge.
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import { isCompleteSttSessionEventContext } from 'shared/stt/sessionEventContext';
import type {
  SttEventContext,
  SttEventSubscriptionSession,
  SttStreamingEvent,
} from 'shared/stt/types';

import type { SttEventSubscriptionFacade } from '../domain/InterviewFacade';
import type { SttUnifiedEventBridge } from '../stt/sttProviderTypes';
import { normalizeStreamingError } from './mappers/preloadInterviewFacade.errors';
import { createStreamingUnavailableError } from './mappers/preloadInterviewFacade.helpers';
import {
  type SttSessionRouteContext,
  isSameSttCapabilityRoute,
} from './sttSessionRouteContext';

export class PreloadSttEventSubscriptionFacade
  implements SttEventSubscriptionFacade
{
  private readonly source: PreloadSttEventSubscriptionSource;

  constructor(
    source: PreloadSttEventSubscriptionSource = new PreloadSttEventSubscriptionSource()
  ) {
    this.source = source;
  }

  public subscribe(
    /** 中文：接收当前冻结 STT 会话的归一化增量事件。 */
    onEvent: (event: SttStreamingEvent) => void,
    /** 中文：设置层在启动边界冻结的路由；订阅层不读取设置 Store。 */
    route: SttCapabilityRoute
  ): SttEventSubscriptionSession {
    return this.source.subscribe(onEvent, route);
  }
}

export class PreloadSttEventSubscriptionSource {
  private readonly sessionRouteContext?: SttSessionRouteContext;
  /** 中文：统一 STT 事件桥；流式展示只做表现层投影，不再直接订阅 window.App。 */
  private readonly eventBridge?: SttUnifiedEventBridge;

  constructor(options?: {
    /** 中文：读取当前活动会话快照，不读取设置 Store。 */
    sessionRouteContext?: SttSessionRouteContext;
    /** 中文：接收已经完成会话过滤和 Provider 归一化的统一事件。 */
    eventBridge?: SttUnifiedEventBridge;
  }) {
    this.sessionRouteContext = options?.sessionRouteContext;
    this.eventBridge = options?.eventBridge;
  }

  public subscribe(
    /** 中文：接收当前冻结 STT 会话的归一化增量事件。 */
    onEvent: (event: SttStreamingEvent) => void,
    /** 中文：设置层在启动边界冻结的路由；用于校验事件订阅代际。 */
    route: SttCapabilityRoute
  ): SttEventSubscriptionSession {
    if (!this.eventBridge) {
      onEvent(createStreamingUnavailableError());
      return {
        stop: async () => undefined,
        cancel: async () => undefined,
        unsubscribe: () => undefined,
      };
    }

    // 中文：若 Facade 已先建立会话，则复用同一代际，避免停止时无法清理旧快照。
    const currentSession = this.sessionRouteContext?.current() ?? null;
    if (
      currentSession &&
      !isSameSttCapabilityRoute(currentSession.route, route)
    ) {
      throw {
        code: 'conflict',
        reason: 'stt_route_mismatch',
      };
    }
    const sessionSnapshot =
      currentSession ?? this.sessionRouteContext?.begin(route) ?? null;
    const sessionGeneration = sessionSnapshot?.generation;
    const isCurrentSession = (eventContext?: SttEventContext): boolean => {
      if (!this.sessionRouteContext) {
        return true;
      }
      if (sessionGeneration === undefined) {
        return Boolean(this.sessionRouteContext.current());
      }
      if (!eventContext) {
        // 中文：存在会话边界时，缺少身份的事件不能进入流式业务交付。
        return false;
      }
      if (!isCompleteSttSessionEventContext(eventContext)) {
        // 中文：仅有代次不足以隔离并发会话，必须同时校验作用域和会话 ID。
        return false;
      }
      if (eventContext.sessionGeneration !== sessionGeneration) {
        return false;
      }
      const active = this.sessionRouteContext.current();
      if (
        !active ||
        active.generation !== sessionGeneration ||
        active.scopeKey !== eventContext.scopeKey ||
        active.sessionId !== eventContext.sessionId
      ) {
        return false;
      }
      return true;
    };

    return this.createManagedSession(onEvent, emit => {
      const stopEvents = this.eventBridge?.onEvent(event => {
        // 中文：统一桥已经完成 Provider 归一化；此处只做会话校验和展示事件投影。
        if (!isCurrentSession(event.context)) {
          return;
        }
        if (event.kind === 'partial') {
          emit({
            type: 'partial',
            text: event.text,
            ...(event.segmentIdentity
              ? { segmentIdentity: event.segmentIdentity }
              : {}),
            ...(event.textMode ? { textMode: event.textMode } : {}),
          });
          return;
        }
        if (event.kind === 'final') {
          emit({
            type: 'final',
            text: event.text,
            ...(event.segmentIdentity
              ? { segmentIdentity: event.segmentIdentity }
              : {}),
            ...(event.textMode ? { textMode: event.textMode } : {}),
          });
          return;
        }
        this.emitNormalizedError(emit, event.error);
      });
      return () => {
        stopEvents?.();
      };
    });
  }

  private createManagedSession(
    onEvent: (event: SttStreamingEvent) => void,
    subscribe: (emit: (event: SttStreamingEvent) => void) => () => void
  ): SttEventSubscriptionSession {
    let active = true;
    const emit = (event: SttStreamingEvent) => {
      if (!active) {
        return;
      }
      onEvent(event);
    };
    const stopStream = subscribe(emit);
    const unsubscribe = () => {
      if (!active) {
        return;
      }
      active = false;
      stopStream?.();
    };
    return {
      stop: async () => {
        unsubscribe();
      },
      cancel: async () => {
        unsubscribe();
      },
      unsubscribe,
    };
  }

  private emitNormalizedError(
    emit: (event: SttStreamingEvent) => void,
    error: unknown
  ): void {
    emit(normalizeStreamingError(error));
  }
}
