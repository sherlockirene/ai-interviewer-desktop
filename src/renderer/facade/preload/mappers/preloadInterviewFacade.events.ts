// STT preload event helpers for session filtering and bridge composition.
import { isCompleteSttSessionEventContext } from 'shared/stt/sessionEventContext';
import type { SttEventContext } from 'shared/stt/types';
import type { SttEventBridge } from '../../stt/sttEventBridge';
import type { SttUnifiedEventBridge } from '../../stt/sttProviderTypes';
import type { SttSessionRouteContext } from '../sttSessionRouteContext';
import { createUnifiedSttEventBridge } from './preloadInterviewFacade.helpers';

export const createNoopUnsubscribe = () => () => undefined;

export const createPreloadSttEventBridge = (input: {
  baseSttEvents: SttEventBridge;
  /** 中文：当前活动 STT 会话快照；不得读取设置 Store。 */
  sessionRouteContext: SttSessionRouteContext;
}): SttUnifiedEventBridge => {
  const isCurrentSessionEvent = (
    /** 中文：原始事件携带的产生会话身份；云端事件必须提供。 */
    context?: SttEventContext
  ): boolean => {
    const currentSession = input.sessionRouteContext.current();
    if (!currentSession) {
      return false;
    }
    if (!isCompleteSttSessionEventContext(context)) return false;
    return (
      currentSession.generation === context.sessionGeneration &&
      currentSession.scopeKey === context.scopeKey &&
      currentSession.sessionId === context.sessionId
    );
  };

  // 中文：先按完整会话身份过滤，再把 Preload 已投影的文本继续向上转发。
  const sessionScopedSttEvents: SttEventBridge = {
    onPartial: listener =>
      input.baseSttEvents.onPartial(
        (text, context, providerMeta, segmentIdentity, textMode) => {
          if (!isCurrentSessionEvent(context)) return;
          if (textMode) {
            listener(text, context, providerMeta, segmentIdentity, textMode);
          } else if (segmentIdentity) {
            listener(text, context, providerMeta, segmentIdentity);
          } else {
            listener(text, context, providerMeta);
          }
        }
      ),
    onFinal: listener =>
      input.baseSttEvents.onFinal(
        (text, context, providerMeta, segmentIdentity, textMode) => {
          if (!isCurrentSessionEvent(context)) return;
          if (textMode) {
            listener(text, context, providerMeta, segmentIdentity, textMode);
          } else if (segmentIdentity) {
            listener(text, context, providerMeta, segmentIdentity);
          } else {
            listener(text, context, providerMeta);
          }
        }
      ),
    onError: listener =>
      input.baseSttEvents.onError(
        (error, context, providerMeta, segmentIdentity) => {
          if (!isCurrentSessionEvent(context)) return;
          listener(error, context, providerMeta, segmentIdentity);
        }
      ),
  };
  const unifiedEvents = createUnifiedSttEventBridge(
    sessionScopedSttEvents,
    () => input.sessionRouteContext.current()?.route.providerId ?? null
  );
  return {
    onEvent: listener => {
      const stopUnifiedEvents = unifiedEvents.onEvent(event => {
        // 中文：没有活动会话时丢弃迟到事件，避免停止后的旧事件污染页面状态。
        if (!input.sessionRouteContext.current()) return;
        // 中文：Provider 专属事件已由 Preload Adapter 投影，这里只做统一转发。
        listener(event);
      });
      return () => {
        stopUnifiedEvents();
      };
    },
  };
};
