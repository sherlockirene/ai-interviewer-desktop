// 中文：共享文件导入任务的可暂停累计超时预算，不持有任务或 UI 状态。

/** 中文：为多段解析/OCR操作共享一个有界累计时间预算。 */
export const createDocumentImportTimeout = (
  /** 中文：当前完整任务可累计使用的毫秒数。 */ timeoutMs: number,
  /** 中文：预算耗尽时由任务销毁底层资源并报告错误。 */ onTimeout: () => void
) => {
  let remainingMs = timeoutMs;
  return {
    /** 中文：新文件或用户重试时重新开始完整预算。 */ reset: () => {
      remainingMs = timeoutMs;
    },
    /** 中文：启动本段预算并返回停止计时及扣除已用时间的函数。 */ start: () => {
      const beganAt = Date.now();
      const timer = setTimeout(onTimeout, remainingMs);
      return () => {
        clearTimeout(timer);
        remainingMs = Math.max(0, remainingMs - (Date.now() - beganAt));
      };
    },
  };
};
