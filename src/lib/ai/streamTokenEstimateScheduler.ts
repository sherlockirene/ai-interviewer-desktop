/** 单个流式请求在一个估算窗口内合并后的 token 输入。 */
export type StreamTokenEstimateBatch = {
  /** 当前窗口内合并的新增原始文本。 */
  text: string;
  /** 当前窗口内最新的完整 reasoning 状态。 */
  reasoning?: string;
};

/** 流式 token 估算调度器的创建参数。 */
export type CreateStreamTokenEstimateSchedulerInput = {
  /** 一个估算窗口结束时接收合并数据的回调。 */
  onFlush: (batch: StreamTokenEstimateBatch) => void;
  /** 两次增量 token 估算之间允许的最短时间间隔，默认 200ms。 */
  minIntervalMs?: number;
};

/** 流式 token 估算的默认最短刷新间隔；避免每个增量都触发 tokenizer。 */
export const DEFAULT_STREAM_TOKEN_ESTIMATE_INTERVAL_MS = 200;

/** 每个 AI 流请求独立拥有的 token 估算调度器。 */
export type StreamTokenEstimateScheduler = {
  /** 追加原始文本和最新 reasoning 状态，只安排后续刷新。 */
  append: (delta: { text?: string; reasoning?: string }) => void;
  /** 在请求终态前同步刷新当前待处理批次。 */
  flush: () => void;
  /** 取消计时器并丢弃未刷新的批次。 */
  cancel: () => void;
};

/**
 * 创建按时间窗口批量执行的流式 token 估算调度器。
 *
 * 高频流事件只负责拼接原始内容和安排计时器；token calculator 只会在
 * 批次刷新时被调用，避免 tokenizer 调用次数随 chunk 数量线性增长。
 */
export const createStreamTokenEstimateScheduler = (
  /** 调度器配置，包括刷新回调和性能边界。 */
  input: CreateStreamTokenEstimateSchedulerInput
): StreamTokenEstimateScheduler => {
  const minIntervalMs =
    input.minIntervalMs ?? DEFAULT_STREAM_TOKEN_ESTIMATE_INTERVAL_MS;
  let pendingText = '';
  let pendingReasoning: string | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastFlushAt = Date.now();
  let cancelled = false;

  const hasPending = () =>
    pendingText.length > 0 || pendingReasoning !== undefined;

  const clearScheduledFlush = () => {
    if (timer === undefined) return;
    clearTimeout(timer);
    timer = undefined;
  };

  const flush = () => {
    clearScheduledFlush();
    if (cancelled || !hasPending()) return;

    const batch: StreamTokenEstimateBatch = {
      text: pendingText,
      ...(pendingReasoning !== undefined
        ? { reasoning: pendingReasoning }
        : {}),
    };
    pendingText = '';
    pendingReasoning = undefined;
    lastFlushAt = Date.now();
    input.onFlush(batch);
  };

  const scheduleFlush = () => {
    if (cancelled || timer !== undefined || !hasPending()) return;

    const elapsed = Date.now() - lastFlushAt;
    // 达到阈值只表示批次已经足够大，仍必须遵守最短时间间隔。
    const delay = Math.max(0, minIntervalMs - elapsed);
    timer = setTimeout(flush, delay);
  };

  return {
    append: delta => {
      if (cancelled) return;
      if (delta.text) {
        pendingText += delta.text;
      }
      if (delta.reasoning !== undefined) {
        pendingReasoning = delta.reasoning;
      }
      // 中文：只按时间窗口安排一次刷新，不在高频调用栈同步执行 tokenizer。
      if (hasPending()) {
        scheduleFlush();
      }
    },
    flush,
    cancel: () => {
      cancelled = true;
      clearScheduledFlush();
      pendingText = '';
      pendingReasoning = undefined;
    },
  };
};
