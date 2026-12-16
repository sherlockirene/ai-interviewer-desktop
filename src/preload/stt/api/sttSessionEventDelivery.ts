// 将 STT 会话执行器事件收口到唯一的 Preload 业务事件桥。
import type { SttDeliveryEvent } from 'preload/ai/request/stt/sttExecutionTypes';
import type { ReturnTypeOfCreateSttEventHandlers } from './sttStateSync';

type SttSessionEventHandlers = Pick<
  ReturnTypeOfCreateSttEventHandlers,
  'emitPartial' | 'emitFinal' | 'emitError'
>;

const toEventContext = (event: SttDeliveryEvent) => ({
  /** 中文：把会话执行器代次映射为跨进程事件代次。 */
  sessionGeneration: event.context.generation,
  /** 中文：保留业务并发隔离作用域。 */
  scopeKey: event.context.scopeKey,
  /** 中文：保留跨进程会话唯一标识。 */
  sessionId: event.context.sessionId,
});

const toTerminalError = (event: SttDeliveryEvent) => {
  if (event.error) {
    return event.error;
  }
  if (event.phase === 'timeout') {
    return { code: 'timeout' as const, reason: 'stt_timeout' };
  }
  if (event.phase === 'cancelled') {
    return { code: 'retryable' as const, reason: 'cancelled' };
  }
  return { code: 'fatal' as const, reason: 'stt_session_failed' };
};

/**
 * 创建唯一 STT 会话事件交付器。
 *
 * 任意 Provider 结果和系统原生结果都先进入公共 AI 会话或业务作用域，再由
 * 这里转发到同一组 Preload 事件监听器；业务层不再拥有第二套事件出口。
 */
export const createSttSessionEventDelivery = (
  /** 中文：Preload 唯一的 partial/final/error 事件桥。 */
  handlers: SttSessionEventHandlers
) => {
  return (event: SttDeliveryEvent): void => {
    const context = toEventContext(event);
    if (event.phase === 'partial') {
      if (event.segmentIdentity) {
        if (event.textMode) {
          handlers.emitPartial(
            event.text,
            context,
            event.providerMeta,
            event.segmentIdentity,
            event.textMode
          );
        } else {
          handlers.emitPartial(
            event.text,
            context,
            event.providerMeta,
            event.segmentIdentity
          );
        }
      } else if (event.textMode) {
        handlers.emitPartial(
          event.text,
          context,
          event.providerMeta,
          undefined,
          event.textMode
        );
      } else {
        handlers.emitPartial(event.text, context, event.providerMeta);
      }
      return;
    }
    if (event.phase === 'final') {
      if (event.segmentIdentity) {
        if (event.textMode) {
          handlers.emitFinal(
            event.text,
            context,
            event.providerMeta,
            event.segmentIdentity,
            event.textMode
          );
        } else {
          handlers.emitFinal(
            event.text,
            context,
            event.providerMeta,
            event.segmentIdentity
          );
        }
      } else if (event.textMode) {
        handlers.emitFinal(
          event.text,
          context,
          event.providerMeta,
          undefined,
          event.textMode
        );
      } else {
        handlers.emitFinal(event.text, context, event.providerMeta);
      }
      return;
    }
    if (event.segmentIdentity) {
      handlers.emitError(
        toTerminalError(event),
        context,
        event.providerMeta,
        event.segmentIdentity
      );
    } else {
      handlers.emitError(toTerminalError(event), context, event.providerMeta);
    }
  };
};
