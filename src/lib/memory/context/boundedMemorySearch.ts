// 面试中对可选长期检索设置有界等待，不中断已发出的外部调用。
/** 中文：按请求设置等待上限；超时只影响当前回答，不取消上游请求。 */
export const boundedMemorySearch = async <T>(
  /** 中文：已经启动的检索任务。 */ search: Promise<T>,
  /** 中文：最长等待毫秒数；缺省表示不限制。 */ timeoutMs?: number
): Promise<T> => {
  if (timeoutMs === undefined || !Number.isFinite(timeoutMs) || timeoutMs <= 0)
    return search;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      search,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error('memory_search_timeout')),
          timeoutMs
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
};
