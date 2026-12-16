// Shared runtime validation for STT session event identity.
import type { SttEventContext, SttSessionEventContext } from './types';

/**
 * 中文：判断跨边界 STT 事件是否携带可用于并发隔离的完整会话身份。
 *
 * 只有同时具备代次、作用域和会话 ID 的事件，才能进入业务或展示层。
 * 这条规则集中在共享层，避免 Preload 与 Renderer 各自演化出不同的放行条件。
 */
export const isCompleteSttSessionEventContext = (
  /** 中文：待校验的 STT 事件会话上下文；缺失时表示事件没有身份。 */
  context?: SttEventContext
): context is SttSessionEventContext =>
  Boolean(
    context &&
      Number.isFinite(context.sessionGeneration) &&
      typeof context.scopeKey === 'string' &&
      context.scopeKey.length > 0 &&
      typeof context.sessionId === 'string' &&
      context.sessionId.length > 0
  );
