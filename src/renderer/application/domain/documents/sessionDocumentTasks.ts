// 中文：会话删除与活动文档任务的轻量生命周期桥，不拥有文档或业务状态。
const tasks = new Map<string, Set<() => void>>();
/** 中文：挂接取消回调，卸载时注销，避免已关闭的目标继续接收通知。 */
export const registerSessionDocumentTask = (
  /** 中文：活动文档所属会话。 */ sessionId: string,
  /** 中文：使对应任务的解析/OCR和提交门禁一起失效。 */ cancel: () => void
): (() => void) => {
  const listeners = tasks.get(sessionId) ?? new Set<() => void>();
  listeners.add(cancel);
  tasks.set(sessionId, listeners);
  return () => {
    listeners.delete(cancel);
    if (listeners.size === 0) tasks.delete(sessionId);
  };
};
/** 中文：只有会话删除成功才停止其任务，不干扰其他会话。 */
export const invalidateSessionDocumentTasks = (
  /** 中文：已经由持久化确认删除的会话。 */ sessionId: string
): void => {
  const listeners = tasks.get(sessionId);
  tasks.delete(sessionId);
  if (listeners) for (const cancel of listeners) cancel();
};
