// 统一维护 Renderer 侧仍存活的 AI 流会话取消句柄。

/**
 * 一次流式任务注册到公共取消网关的本地句柄。
 *
 * 这里不暴露任务字段，也不负责 Provider 选择；句柄只允许真正终止对应流会话。
 */
export type AiTaskStreamCancellationHandle = {
  /** 立即结束当前 Renderer 流交付并触发公共终态；底层 transport 由网关另行取消。 */
  cancel: () => void;
};

const handlesByScope = new Map<
  string,
  Set<AiTaskStreamCancellationHandle>
>();

/**
 * 注册一个按作用域隔离的流取消句柄。
 *
 * 返回值只撤销本次注册，不会影响同一作用域之外的请求。
 */
export const registerAiTaskStreamCancellation = (
  /** 中文：当前请求用于取消隔离的稳定作用域键。 */
  scopeKey: string,
  /** 中文：当前请求的真实流会话取消句柄。 */
  handle: AiTaskStreamCancellationHandle
): (() => void) => {
  const normalizedScopeKey = scopeKey.trim();
  if (!normalizedScopeKey) {
    return () => undefined;
  }

  let handles = handlesByScope.get(normalizedScopeKey);
  if (!handles) {
    handles = new Set<AiTaskStreamCancellationHandle>();
    handlesByScope.set(normalizedScopeKey, handles);
  }
  handles.add(handle);

  let registered = true;
  return () => {
    if (!registered) {
      return;
    }
    registered = false;
    handles?.delete(handle);
    if (handles?.size === 0) {
      handlesByScope.delete(normalizedScopeKey);
    }
  };
};

/**
 * 取消指定作用域内仍存活的 Renderer 流会话。
 *
 * 只处理明确的作用域，避免一个会话的取消误伤其他面试会话。
 */
export const cancelAiTaskStreamsForScope = (
  /** 中文：需要被取消的请求作用域键。 */
  scopeKey: string
): boolean => {
  const normalizedScopeKey = scopeKey.trim();
  const handles = handlesByScope.get(normalizedScopeKey);
  if (!handles || handles.size === 0) {
    return false;
  }

  let cancelled = false;
  for (const handle of Array.from(handles)) {
    cancelled = true;
    try {
      handle.cancel();
    } catch {
      // 中文：单个流会话异常不能阻止同一作用域的其他句柄继续收口。
    }
  }
  return cancelled;
};
