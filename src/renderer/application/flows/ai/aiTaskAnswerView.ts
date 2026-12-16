import type {
  AiAnswer,
  AiAnswerState,
  AiError,
  AiPerformanceMetrics,
  PartialAnswer,
} from '../../../domain/ai/contracts';
import type { AiTaskPresentationSnapshot } from './aiTaskPresentationStore';
import type { AiTaskRequestState } from './aiTaskRequestController';

/** 中文：为仍使用 Live QA 视图的边界提供空的部分回答，不保存流式正文。 */
const createEmptyPartialAnswer = (): PartialAnswer => ({
  summary: '',
  keyPoints: [],
  explanation: '',
  reasoning: '',
  fieldStatus: {
    summary: 'pending',
    keyPoints: 'pending',
    explanation: 'pending',
    reasoning: 'pending',
  },
});

/** 中文：验证公共快照中的结果是否满足 Live QA 视图的最小结构。 */
const isAiAnswer = (value: unknown): value is AiAnswer => {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<AiAnswer>;
  return (
    typeof candidate.summary === 'string' &&
    Array.isArray(candidate.keyPoints) &&
    candidate.keyPoints.every(point => typeof point === 'string') &&
    typeof candidate.explanation === 'string'
  );
};

/** 中文：把公共结果快照转换成旧 Live 组件需要的部分回答视图。 */
const toPartialAnswer = (answer: AiAnswer): PartialAnswer => ({
  summary: answer.summary,
  keyPoints: [...answer.keyPoints],
  explanation: answer.explanation,
  reasoning: answer.reasoning ?? '',
  fieldStatus: {
    summary: answer.summary.trim() ? 'done' : 'pending',
    keyPoints: answer.keyPoints.some(point => point.trim()) ? 'done' : 'pending',
    explanation: answer.explanation.trim() ? 'done' : 'pending',
    reasoning: answer.reasoning?.trim() ? 'done' : 'pending',
  },
});

/** 中文：判断控制器中已经归一化的 AI 错误，保留超时/网络/配置等产品语义。 */
const isAiError = (value: unknown): value is AiError => {
  if (typeof value !== 'object' || value === null) return false;
  const type = (value as { type?: unknown }).type;
  return (
    type === 'timeout' ||
    type === 'cancelled' ||
    type === 'provider' ||
    type === 'network' ||
    type === 'validation'
  );
};

/** 中文：将失败原始对象转换为 Live 组件可显示的错误；已归一化错误原样保留。 */
const toAiError = (error: unknown): AiError => ({
  ...(isAiError(error)
    ? error
    : {
        type: 'provider' as const,
        message: error instanceof Error ? error.message : String(error),
      }),
});

/** 中文：无结果时仍提供稳定的兼容性能形状，避免页面访问未定义字段。 */
const emptyPerformance = (): AiPerformanceMetrics => ({
  totalDurationMs: 0,
  streamDeltaCount: 0,
  streamFallbackOccurred: false,
});

/** 中文：将通用请求生命周期和同作用域公共结果投影为 Live QA 只读视图。 */
export const toAiAnswerStateView = (
  /** 中文：请求控制器维护的低频生命周期状态。 */
  state: AiTaskRequestState,
  /** 中文：同一请求作用域的公共页面结果快照。 */
  snapshot: AiTaskPresentationSnapshot<unknown> | undefined
): AiAnswerState => {
  if (state.status === 'idle') return { status: 'idle' };

  // 中文：requesting/streaming 只投影低频生命周期；流式结果由答案叶子直接订阅。
  // 中文：completed/stopped 才把最终领域结果交给需要终态快照的业务兼容层。
  const exposesResult =
    state.status === 'completed' ||
    state.status === 'stopped' ||
    state.status === 'failed';
  const answer =
    exposesResult && isAiAnswer(snapshot?.result) ? snapshot.result : undefined;
  const partialAnswer = answer ? toPartialAnswer(answer) : createEmptyPartialAnswer();
  const stream = {
    partialAnswer,
    phase:
      snapshot?.phase === 'stopped'
        ? ('cancelled_partial' as const)
        : ('streaming' as const),
    deltaCount: 0,
  };
  const base = {
    generation: state.generation,
    question: state.question,
    ...(state.cardId ? { cardId: state.cardId } : {}),
    ...(state.inputImages ? { inputImages: state.inputImages } : {}),
  };

  switch (state.status) {
    case 'requesting':
      return { status: 'requesting', ...base };
    case 'streaming':
      return { status: 'streaming', ...base, partialAnswer, stream };
    case 'completed':
      return answer
        ? {
            status: 'completed',
            ...base,
            answer,
            performance: answer.performance ?? emptyPerformance(),
            ...(state.persistenceStatus
              ? { persistenceStatus: state.persistenceStatus }
              : {}),
          }
        : {
            status: 'failed',
            ...base,
            error: {
              type: 'validation',
              message: 'AI task completed without a usable answer',
            },
          };
    case 'stopped':
      return {
        status: 'stopped',
        ...base,
        ...(answer ? { answer } : {}),
        stream,
        performance: answer?.performance ?? emptyPerformance(),
        ...(state.persistenceStatus
          ? { persistenceStatus: state.persistenceStatus }
          : {}),
      };
    case 'failed':
      return {
        status: 'failed',
        ...base,
        error: toAiError(state.error),
        ...(answer ? { stream } : {}),
      };
  }
};
