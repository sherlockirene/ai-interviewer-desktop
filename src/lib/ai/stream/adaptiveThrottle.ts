// src/lib/ai/stream/adaptiveThrottle.ts
import { STREAM_THROTTLE_BOUNDS } from './streamThrottleConfig';

/** 节流器接收的当前文本和 reasoning 状态。 */
export type ThrottleInput = {
  /** 当前文本增量。 */
  content?: string;
  /** 当前累计 reasoning 状态。 */
  reasoning?: string;
};

/** 自适应节流器的内部状态。 */
type AdaptiveThrottleState = {
  /** 上次发送时间。 */
  lastEmitTime: number;
  /** 尚未发送的文本增量。 */
  accumulatedContent: string;
  /** 尚未发送的最新 reasoning 状态。 */
  accumulatedReasoning: string;
  /** 当前速度窗口内收到的 chunk 数。 */
  recentChunkCount: number;
  /** 当前速度窗口的起始时间。 */
  recentChunkTimeWindow: number;
};

/** 统一节流控制器接口。 */
export type AdaptiveThrottleController = {
  /** 累积一个增量并返回是否应立即发送。 */
  accumulate: (input: ThrottleInput) => { immediate: boolean };
  /** 判断当前时间是否达到发送间隔。 */
  checkEmit: (now: number) => boolean;
  /** 记录实际发送时间。 */
  markEmitted: (now: number) => void;
  /** 读取上次实际发送时间，用于计算下一次定时器延迟。 */
  getLastEmitTime: () => number;
  /** 读取待发送内容。 */
  getAccumulated: () => ThrottleInput;
  /** 清空待发送内容。 */
  clearAccumulated: () => void;
  /** 计算下一次发送间隔。 */
  calculateNextInterval: (now: number) => number;
};

const calculateAdaptiveInterval = (
  /** 文本或 reasoning 的基础间隔。 */
  baseInterval: number,
  /** 节流器当前状态。 */
  state: AdaptiveThrottleState,
  /** 当前高精度时间。 */
  now: number
): number => {
  const { SPEED_WINDOW_MS, MIN_INTERVAL, MAX_INTERVAL } =
    STREAM_THROTTLE_BOUNDS;

  // 检查是否需要重置速度窗口
  const timeSinceWindowStart = now - state.recentChunkTimeWindow;
  if (timeSinceWindowStart > SPEED_WINDOW_MS) {
    state.recentChunkCount = 0;
    state.recentChunkTimeWindow = now;
  }

  // 密度越高，间隔越长
  const densityFactor = Math.min(state.recentChunkCount / 5, 1);
  const adaptiveInterval =
    baseInterval + (MAX_INTERVAL - baseInterval) * densityFactor;

  return Math.max(MIN_INTERVAL, Math.min(MAX_INTERVAL, adaptiveInterval));
};

export const createAdaptiveThrottle = (
  /** 文本增量基础发送间隔。 */
  baseContentInterval: number,
  /** reasoning 基础发送间隔。 */
  baseReasoningInterval: number
): AdaptiveThrottleController => {
  const state: AdaptiveThrottleState = {
    lastEmitTime: 0,
    accumulatedContent: '',
    accumulatedReasoning: '',
    recentChunkCount: 0,
    recentChunkTimeWindow: performance.now(),
  };

  return {
    accumulate: (input: ThrottleInput): { immediate: boolean } => {
      const { LARGE_CHUNK_THRESHOLD, MAX_ACCUMULATED_LENGTH } =
        STREAM_THROTTLE_BOUNDS;
      const contentLength = input.content?.length || 0;

      // 超大 chunk 立即发送
      if (contentLength > LARGE_CHUNK_THRESHOLD) {
        return { immediate: true };
      }

      // 检查累积上限
      const nextReasoningLength = Math.max(
        state.accumulatedReasoning.length,
        input.reasoning?.length ?? 0
      );
      const newAccumulatedLength =
        state.accumulatedContent.length + contentLength + nextReasoningLength;

      if (newAccumulatedLength > MAX_ACCUMULATED_LENGTH) {
        return { immediate: true };
      }

      // 正常累积
      if (input.content) state.accumulatedContent += input.content;
      // raw stream runner 传入的是当前完整 reasoning，必须覆盖而不是重复拼接。
      if (input.reasoning) state.accumulatedReasoning = input.reasoning;
      state.recentChunkCount++;

      return { immediate: false };
    },

    checkEmit: (now: number): boolean => {
      const contentInterval = calculateAdaptiveInterval(
        baseContentInterval,
        state,
        now
      );
      const reasoningInterval = calculateAdaptiveInterval(
        baseReasoningInterval,
        state,
        now
      );
      const effectiveInterval = Math.min(contentInterval, reasoningInterval);

      return now - state.lastEmitTime >= effectiveInterval;
    },

    markEmitted: (now: number) => {
      state.lastEmitTime = now;
    },

    getLastEmitTime: () => state.lastEmitTime,

    getAccumulated: (): ThrottleInput => ({
      content: state.accumulatedContent,
      reasoning: state.accumulatedReasoning,
    }),

    clearAccumulated: () => {
      state.accumulatedContent = '';
      state.accumulatedReasoning = '';
    },

    calculateNextInterval: (now: number): number => {
      const contentInterval = calculateAdaptiveInterval(
        baseContentInterval,
        state,
        now
      );
      const reasoningInterval = calculateAdaptiveInterval(
        baseReasoningInterval,
        state,
        now
      );
      return Math.min(contentInterval, reasoningInterval);
    },
  };
};
