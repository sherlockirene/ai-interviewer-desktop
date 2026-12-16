/** 自动问题从建卡到请求完成期间的取消信号，按会话和卡片隔离。 */
const pending = new Map<string, Set<AbortController>>();

/** 中文：对指定卡片登记请求，释放函数只移除本次登记。 */
export const registerReplayPendingAi = (
  /** 中文：问题所属的面试会话。 */
  sessionId: string,
  /** 中文：当前自动问题创建的卡片。 */
  cardId: string
) => {
  const key = JSON.stringify([sessionId, cardId]);
  const controllers = pending.get(key) ?? new Set<AbortController>();
  const controller = new AbortController();
  controllers.add(controller);
  pending.set(key, controllers);
  return {
    signal: controller.signal,
    release: () => {
      controllers.delete(controller);
      if (controllers.size === 0 && pending.get(key) === controllers)
        pending.delete(key);
    },
  };
};

/** 中文：用户明确删除或取消指定卡片时，撤销其尚未开始的请求。 */
export const cancelReplayPendingAi = (
  /** 中文：被操作卡片所属的会话。 */
  sessionId: string,
  /** 中文：被操作卡片的身份。 */
  cardId: string
): void => {
  const key = JSON.stringify([sessionId, cardId]);
  for (const controller of pending.get(key) ?? []) controller.abort();
  pending.delete(key);
};
