import { hasMeaningfulAnswer } from 'renderer/application/domain/ai/answerSemantics';
// State builders for InterviewOverlay view derivation.
import type {
  AnswerViewModel,
  InterviewViewState,
} from 'renderer/application/types/InterviewApplicationTypes';
import type {
  AiAnswer,
  AiAnswerState,
  PartialAnswer,
} from 'renderer/domain/ai/contracts';

import type { MicState, STTState } from '../InterviewOverlay';

type OverlayModel = {
  micState: MicState;
  sttState: STTState;
  isAwaiting: boolean;
  micErrorMessage?: string;
  sttErrorMessage?: string;
};

const MICROPHONE_PERMISSION_DENIED_TEXT = 'Microphone permission denied.';

export const buildOverlayModel = (
  viewState: InterviewViewState,
  newAiState?: AiAnswerState | null
): OverlayModel => {
  // 中文：AI 状态只来自当前任务作用域；没有绑定任务时仅使用产品状态判断等待态。
  const aiStatus = newAiState?.status ?? 'idle';
  const isAwaiting = newAiState
    ? aiStatus === 'requesting' || aiStatus === 'streaming'
    : viewState.status === 'awaiting_ai';

  const isAiPermissionDenied =
    viewState.status === 'permission_denied' && aiStatus === 'failed';
  const isSttErrorStatus =
    viewState.status === 'permission_denied' && !isAiPermissionDenied;

  const micState = isSttErrorStatus
    ? 'error'
    : viewState.stt.status === 'listening'
      ? 'capturing'
      : 'idle';
  const sttState = isSttErrorStatus
    ? 'error'
    : viewState.stt.status === 'listening'
      ? 'capturing'
      : 'idle';
  return {
    micState,
    sttState,
    isAwaiting,
    micErrorMessage: isSttErrorStatus
      ? MICROPHONE_PERMISSION_DENIED_TEXT
      : undefined,
    sttErrorMessage: isSttErrorStatus
      ? MICROPHONE_PERMISSION_DENIED_TEXT
      : undefined,
  };
};

// Helper to detect usage type and convert to DisplayUsage format
type FinalTokenUsageShape = {
  input: number;
  output: number;
  textInputTokens?: number;
  imageInputTokens?: number;
  audioInputTokens?: number;
  videoInputTokens?: number;
  cachedInputTokens?: number;
  rawUsagePayload?: unknown;
};

type UsageWithMultimodalFields = {
  input?: number;
  output?: number;
  textInputTokens?: number;
  imageInputTokens?: number;
  audioInputTokens?: number;
  videoInputTokens?: number;
  cachedInputTokens?: number;
  rawUsagePayload?: unknown;
};

const extractMultimodalFields = (
  usage: UsageWithMultimodalFields
): Omit<FinalTokenUsageShape, 'input' | 'output'> => {
  const result: Omit<FinalTokenUsageShape, 'input' | 'output'> = {};
  if (typeof usage.textInputTokens === 'number') {
    result.textInputTokens = usage.textInputTokens;
  }
  if (typeof usage.imageInputTokens === 'number') {
    result.imageInputTokens = usage.imageInputTokens;
  }
  if (typeof usage.audioInputTokens === 'number') {
    result.audioInputTokens = usage.audioInputTokens;
  }
  if (typeof usage.videoInputTokens === 'number') {
    result.videoInputTokens = usage.videoInputTokens;
  }
  if (typeof usage.cachedInputTokens === 'number') {
    result.cachedInputTokens = usage.cachedInputTokens;
  }
  if (usage.rawUsagePayload !== undefined) {
    result.rawUsagePayload = usage.rawUsagePayload;
  }
  return result;
};

const convertUsageToFinalTokenUsage = (
  usage: AnswerViewModel['usage'] | AiAnswer['usage'] | undefined
): FinalTokenUsageShape | undefined => {
  if (!usage) return undefined;

  // Check if it's AiUsage format (has inputQuantity/outputQuantity fields)
  if ('inputQuantity' in usage) {
    return {
      input: usage.inputQuantity ?? 0,
      output: usage.outputQuantity ?? 0,
      ...extractMultimodalFields(usage as unknown as UsageWithMultimodalFields),
    };
  }

  // It's already DisplayUsage format
  return {
    input: (usage as { input?: number }).input ?? 0,
    output: (usage as { output?: number }).output ?? 0,
    ...extractMultimodalFields(usage),
  };
};

export const toAnswerPayload = (
  answer?:
    | (AnswerViewModel & { inputImages?: string[] })
    | (AiAnswer & { inputImages?: string[] })
):
  | {
      summary: string;
      keyPoints: string[];
      explanation?: string;
      reasoning?: string;
      inputImages?: string[];
      finalTokenUsage?: FinalTokenUsageShape;
      provider?: { id: string; displayName: string };
      model?: string;
      performance?: {
        totalDurationMs: number;
        firstTokenLatencyMs?: number;
        lastDeltaAt?: number;
        streamDeltaCount: number;
        streamFallbackOccurred: boolean;
        promptTokens?: number;
      };
      /** 中文：只保留可展示的检索状态，不传播底层异常原因。 */
      memorySearchStatus?: AiAnswer['memorySearchStatus'];
      contextUsage?: AiAnswer['contextUsage'];
    }
  | undefined => {
  if (!hasMeaningfulAnswer(answer) && !answer?.inputImages) {
    return undefined;
  }
  return {
    summary: answer?.summary ?? '',
    keyPoints: answer?.keyPoints ?? [],
    explanation: answer?.explanation,
    reasoning: answer?.reasoning,
    inputImages: (answer as { inputImages?: string[] })?.inputImages,
    // Accept both AiUsage and display usage shape from persisted cards.
    finalTokenUsage: convertUsageToFinalTokenUsage(
      answer?.usage as AnswerViewModel['usage'] | AiAnswer['usage']
    ),
    provider: answer?.provider,
    model: answer?.model,
    performance: answer?.performance,
    ...(answer?.contextUsage ? { contextUsage: answer.contextUsage } : {}),
    ...(answer?.memorySearchStatus
      ? { memorySearchStatus: answer.memorySearchStatus }
      : {}),
  };
};

/** 中文：公共页面快照中的 QA 结果候选结构；任务结果仍在公共层保持 unknown。 */
export type AiPresentationAnswerCandidate = {
  /** 中文：当前已投影的摘要文本。 */
  summary: string;
  /** 中文：当前已投影的关键点列表。 */
  keyPoints: string[];
  /** 中文：当前已投影的解释文本。 */
  explanation: string;
  /** 中文：当前已累计的 reasoning 文本。 */
  reasoning?: string;
  /** 中文：QA 流式字段的完成状态。 */
  fieldStatus?: Partial<PartialAnswer['fieldStatus']>;
  /** 中文：本题长期检索降级时保留的安全状态。 */
  memorySearchStatus?: AiAnswer['memorySearchStatus'];
};

/** 中文：检查 QA 页面快照是否具备答案展示需要的基础字段。 */
export const isAnswerPayloadCandidate = (
  /** 中文：公共页面快照中的任务结果。 */
  value: unknown
): value is AiPresentationAnswerCandidate => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as {
    summary?: unknown;
    keyPoints?: unknown;
    explanation?: unknown;
    reasoning?: unknown;
    fieldStatus?: unknown;
    memorySearchStatus?: unknown;
  };
  return (
    typeof candidate.summary === 'string' &&
    Array.isArray(candidate.keyPoints) &&
    candidate.keyPoints.every(point => typeof point === 'string') &&
    typeof candidate.explanation === 'string' &&
    (candidate.reasoning === undefined ||
      typeof candidate.reasoning === 'string') &&
    (candidate.fieldStatus === undefined ||
      (typeof candidate.fieldStatus === 'object' &&
        candidate.fieldStatus !== null)) &&
    (candidate.memorySearchStatus === undefined ||
      candidate.memorySearchStatus === 'degraded')
  );
};

/** 中文：把公共 QA 结果快照转换为已有提词器/答案区展示结构。 */
export const toPresentationAnswer = (value: unknown) =>
  isAnswerPayloadCandidate(value) ? toAnswerPayload(value) : undefined;

/** 中文：把公共 QA 增量快照转换为 AnswerArea 的部分答案结构。 */
export const toPresentationPartialAnswer = (
  /** 中文：TaskSpec 投影出的当前字段快照。 */
  value: unknown
): PartialAnswer | undefined => {
  if (!isAnswerPayloadCandidate(value)) {
    return undefined;
  }
  const fieldStatus = value.fieldStatus ?? {};
  return {
    summary: value.summary,
    keyPoints: value.keyPoints,
    explanation: value.explanation,
    reasoning: value.reasoning ?? '',
    fieldStatus: {
      summary:
        fieldStatus.summary ??
        (value.summary.trim().length > 0 ? 'streaming' : 'pending'),
      keyPoints:
        fieldStatus.keyPoints ??
        (value.keyPoints.length > 0 ? 'streaming' : 'pending'),
      explanation:
        fieldStatus.explanation ??
        (value.explanation.trim().length > 0 ? 'streaming' : 'pending'),
      reasoning: fieldStatus.reasoning,
    },
  };
};
