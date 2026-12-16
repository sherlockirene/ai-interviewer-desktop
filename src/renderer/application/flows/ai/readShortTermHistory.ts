// 短期历史读取设置有界等待，避免本地桥接故障阻塞面试。
/** 中文：等待历史读取，不取消已经发往主进程的只读查询。 */
export const readShortTermHistory = async <T>(
  /** 中文：同会话历史读取操作。 */ read: Promise<T>,
  /** 中文：最多等待的毫秒数。 */ timeoutMs = 500
): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      read,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error('short_term_history_timeout')),
          timeoutMs
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
};
