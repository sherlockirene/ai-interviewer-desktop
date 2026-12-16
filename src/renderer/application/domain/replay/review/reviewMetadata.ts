// Helpers for safely merging replay review metadata.

import {
  buildReviewScoreProfile,
  calculateCandidateInsightCompleteness,
  calculateReviewScoringCompleteness,
} from '../scoring';
import type {
  CardReviewMetadata,
  CardReviewMetadataContainer,
  CardReviewResult,
  ReviewAttemptMetadata,
  ReviewInputCompleteness,
  ReviewSafeError,
  SessionReviewMetadata,
  SessionReviewMetadataContainer,
} from './types';

/** 写入 ready 单卡复盘所需的安全输入。 */
export type MergeCardReviewReadyInput = {
  /** 当前复盘输入哈希；用于后续 stale 判断。 */
  inputHash: string;
  /** 当前复盘输入完整度；决定 UI 是否展示候选人表现评价。 */
  inputCompleteness: ReviewInputCompleteness;
  /** 单卡 AI 复盘结果。 */
  result: CardReviewResult;
  /** 复盘生成完成时间。 */
  generatedAt: number;
};

/** 写入 generating 单卡复盘所需的安全输入。 */
export type MergeCardReviewGeneratingInput = {
  /** 当前复盘输入哈希；用于生成中状态结束后判断 stale。 */
  inputHash: string;
  /** 当前复盘输入完整度；用于生成中也能说明评价边界。 */
  inputCompleteness: ReviewInputCompleteness;
};

/** 写入 error 单卡复盘所需的安全输入。 */
export type MergeCardReviewErrorInput = ReviewSafeError & {
  /** 当前复盘输入哈希；用于重试和 stale 判断。 */
  inputHash: string;
  /** 当前复盘输入完整度；用于错误状态下仍能解释评价边界。 */
  inputCompleteness: ReviewInputCompleteness;
};

/** 写入整轮复盘生成尝试所需的来源快照。 */
export type MergeCandidateSessionReviewGeneratingInput = {
  /** 中文：本次聚合使用的已完成单卡数量。 */
  sourceCardCount: number;
  /** 中文：本次聚合使用的单卡 ID。 */
  sourceCardIds: string[];
  /** 中文：本次未纳入聚合的单卡 ID。 */
  unreviewedCardIds: string[];
  /** 中文：本次整轮任务的输入摘要哈希；没有时保持缺失。 */
  inputHash?: string;
};

/** 写入整轮复盘失败尝试所需的安全错误和来源快照。 */
export type MergeCandidateSessionReviewErrorInput =
  MergeCandidateSessionReviewGeneratingInput & ReviewSafeError;

/** 中文：已经存在正式单卡结果的 metadata，状态只能是 ready 或 stale。 */
type CardReviewResultBackedMetadata = CardReviewMetadata & {
  status: 'ready' | 'stale';
};

/** 中文：正在重试但仍保留正式单卡结果的 metadata。 */
type CardReviewAttemptResultBackedMetadata = CardReviewMetadata & {
  status: 'generating';
  attempt: ReviewAttemptMetadata & {
    previousStatus: 'ready' | 'stale';
  };
};

/** 中文：已经存在正式整轮结果的 metadata，状态只能是 ready 或 stale。 */
type SessionReviewResultBackedMetadata = SessionReviewMetadata & {
  status: 'ready' | 'stale';
  result: NonNullable<SessionReviewMetadata['result']>;
};

/** 中文：正在重试但仍保留正式整轮结果的 metadata。 */
type SessionReviewAttemptResultBackedMetadata = SessionReviewMetadata & {
  status: 'generating';
  result: NonNullable<SessionReviewMetadata['result']>;
  attempt: ReviewAttemptMetadata & {
    previousStatus: 'ready' | 'stale';
  };
};

const isCardReviewMetadata = (value: unknown): value is CardReviewMetadata =>
  typeof value === 'object' &&
  value !== null &&
  ((value as { version?: unknown }).version === 1 ||
    (value as { version?: unknown }).version === 2) &&
  typeof (value as { inputHash?: unknown }).inputHash === 'string';

const isCardReviewResultBacked = (
  value: unknown
): value is CardReviewResultBackedMetadata =>
  isCardReviewMetadata(value) &&
  (value.status === 'ready' || value.status === 'stale');

const isCardReviewAttemptResultBacked = (
  value: unknown
): value is CardReviewAttemptResultBackedMetadata =>
  isCardReviewMetadata(value) &&
  value.status === 'generating' &&
  (value.attempt?.previousStatus === 'ready' ||
    value.attempt?.previousStatus === 'stale');

const isSessionReviewMetadata = (
  value: unknown
): value is SessionReviewMetadata =>
  typeof value === 'object' &&
  value !== null &&
  ((value as { version?: unknown }).version === 1 ||
    (value as { version?: unknown }).version === 2) &&
  typeof (value as { status?: unknown }).status === 'string';

const isSessionReviewResultBacked = (
  value: unknown
): value is SessionReviewResultBackedMetadata =>
  isSessionReviewMetadata(value) &&
  (value.status === 'ready' || value.status === 'stale') &&
  value.result !== undefined;

const isSessionReviewAttemptResultBacked = (
  value: unknown
): value is SessionReviewAttemptResultBackedMetadata =>
  isSessionReviewMetadata(value) &&
  value.status === 'generating' &&
  value.result !== undefined &&
  (value.attempt?.previousStatus === 'ready' ||
    value.attempt?.previousStatus === 'stale');

export const mergeCardReviewReady = (
  metadata: Record<string, unknown>,
  input: MergeCardReviewReadyInput
): CardReviewMetadataContainer => {
  const dimensions = input.result.dimensions ?? {};
  const scoreProfile = buildReviewScoreProfile(dimensions);
  return {
    ...metadata,
    review: {
      version: 2,
      status: 'ready',
      generatedAt: input.generatedAt,
      inputCompleteness: input.inputCompleteness,
      inputHash: input.inputHash,
      ...input.result,
      ...(scoreProfile ? { scoreProfile } : {}),
      scoringCompleteness: calculateReviewScoringCompleteness(dimensions),
      insightCompleteness: calculateCandidateInsightCompleteness(input.result),
    },
  };
};

export const mergeCardReviewGenerating = (
  metadata: Record<string, unknown>,
  input: MergeCardReviewGeneratingInput
): CardReviewMetadataContainer => {
  const existingReview = metadata.review;
  if (
    isCardReviewResultBacked(existingReview) ||
    isCardReviewAttemptResultBacked(existingReview)
  ) {
    const {
      error: _error,
      attempt: _attempt,
      ...canonicalReview
    } = existingReview;
    const previousStatus =
      existingReview.status === 'generating'
        ? existingReview.attempt.previousStatus
        : existingReview.status;
    const previousInputHash =
      existingReview.status === 'generating'
        ? existingReview.attempt.previousInputHash
        : existingReview.inputHash;
    const previousInputCompleteness =
      existingReview.status === 'generating'
        ? existingReview.attempt.previousInputCompleteness
        : existingReview.inputCompleteness;
    return {
      ...metadata,
      review: {
        ...canonicalReview,
        status: 'generating',
        inputHash: input.inputHash,
        inputCompleteness: input.inputCompleteness,
        attempt: {
          status: 'generating',
          inputHash: input.inputHash,
          inputCompleteness: input.inputCompleteness,
          previousStatus,
          previousInputHash,
          previousInputCompleteness,
        },
      },
    };
  }
  return {
    ...metadata,
    review: {
      version: 2,
      status: 'generating',
      inputCompleteness: input.inputCompleteness,
      inputHash: input.inputHash,
      intent: '',
      expectedCapabilities: [],
      reviewFocus: '',
      priority: 'medium',
      attempt: {
        status: 'generating',
        inputHash: input.inputHash,
        inputCompleteness: input.inputCompleteness,
      },
    },
  };
};

export const markCardReviewStaleIfInputChanged = (
  metadata: Record<string, unknown>,
  inputHash: string
): CardReviewMetadataContainer => {
  const review = metadata.review;
  if (!isCardReviewMetadata(review) || review.inputHash === inputHash) {
    return metadata as CardReviewMetadataContainer;
  }
  return {
    ...metadata,
    review: {
      ...review,
      status: 'stale',
    },
  };
};

export const mergeCardReviewError = (
  metadata: Record<string, unknown>,
  input: MergeCardReviewErrorInput
): CardReviewMetadataContainer => {
  const existingReview = metadata.review;
  const error = {
    code: input.code,
    message: input.message,
    retryable: input.retryable,
  };
  if (
    isCardReviewResultBacked(existingReview) ||
    isCardReviewAttemptResultBacked(existingReview)
  ) {
    const previousStatus =
      existingReview.status === 'generating'
        ? existingReview.attempt?.previousStatus
        : existingReview.status;
    const previousInputHash =
      existingReview.status === 'generating'
        ? existingReview.attempt?.previousInputHash
        : existingReview.inputHash;
    const previousInputCompleteness =
      existingReview.status === 'generating'
        ? existingReview.attempt?.previousInputCompleteness
        : existingReview.inputCompleteness;
    const {
      error: _error,
      attempt: _attempt,
      status: _status,
      inputHash: _inputHash,
      inputCompleteness: _inputCompleteness,
      ...canonicalReview
    } = existingReview;
    return {
      ...metadata,
      review: {
        ...canonicalReview,
        status: previousStatus ?? 'ready',
        inputHash: previousInputHash ?? input.inputHash,
        inputCompleteness: previousInputCompleteness ?? input.inputCompleteness,
        attempt: {
          status: 'error',
          inputHash: input.inputHash,
          inputCompleteness: input.inputCompleteness,
          error,
        },
      },
    };
  }
  return {
    ...metadata,
    review: {
      version: 2,
      status: 'error',
      generatedAt: Date.now(),
      inputCompleteness: input.inputCompleteness,
      inputHash: input.inputHash,
      intent: '',
      expectedCapabilities: [],
      reviewFocus: '',
      priority: 'medium',
      error,
    },
  };
};

/** 开始整轮复盘时保留旧报告，仅更新当前尝试状态。 */
export const mergeCandidateSessionReviewGenerating = (
  metadata: Record<string, unknown>,
  input: MergeCandidateSessionReviewGeneratingInput
): SessionReviewMetadataContainer => {
  const existingReview = metadata.review;
  if (
    isSessionReviewResultBacked(existingReview) ||
    isSessionReviewAttemptResultBacked(existingReview)
  ) {
    const {
      error: _error,
      attempt: _attempt,
      ...canonicalReview
    } = existingReview;
    const previousStatus =
      existingReview.status === 'generating'
        ? existingReview.attempt.previousStatus
        : existingReview.status;
    return {
      ...metadata,
      review: {
        ...canonicalReview,
        status: 'generating',
        attempt: {
          status: 'generating',
          inputHash: input.inputHash,
          previousStatus,
        },
      },
    };
  }
  return {
    ...metadata,
    review: {
      version: 2,
      status: 'generating',
      sourceCardCount: input.sourceCardCount,
      sourceCardIds: input.sourceCardIds,
      unreviewedCardIds: input.unreviewedCardIds,
      attempt: {
        status: 'generating',
        ...(input.inputHash ? { inputHash: input.inputHash } : {}),
      },
    },
  };
};

/** 整轮复盘失败时保留旧报告，并把错误归属于本次尝试。 */
export const mergeCandidateSessionReviewError = (
  metadata: Record<string, unknown>,
  input: MergeCandidateSessionReviewErrorInput
): SessionReviewMetadataContainer => {
  const existingReview = metadata.review;
  const error = {
    code: input.code,
    message: input.message,
    retryable: input.retryable,
  };
  if (
    isSessionReviewResultBacked(existingReview) ||
    isSessionReviewAttemptResultBacked(existingReview)
  ) {
    const previousStatus =
      existingReview.status === 'generating'
        ? existingReview.attempt?.previousStatus
        : existingReview.status;
    const {
      error: _error,
      attempt: _attempt,
      status: _status,
      ...canonicalReview
    } = existingReview;
    return {
      ...metadata,
      review: {
        ...canonicalReview,
        status: previousStatus ?? 'ready',
        attempt: {
          status: 'error',
          inputHash: input.inputHash,
          error,
        },
      },
    };
  }
  return {
    ...metadata,
    review: {
      version: 2,
      status: 'error',
      generatedAt: Date.now(),
      sourceCardCount: input.sourceCardCount,
      sourceCardIds: input.sourceCardIds,
      unreviewedCardIds: input.unreviewedCardIds,
      error,
    },
  };
};

/** 保留已有整轮复盘内容并标记过期；不存在有效结果时保持 metadata 不变。 */
export const markCandidateSessionReviewStale = (
  /** 当前会话 metadata。 */ metadata: Record<string, unknown>
): Record<string, unknown> => {
  const review = metadata.review;
  if (
    typeof review !== 'object' ||
    review === null ||
    !('result' in review) ||
    (review as { result?: unknown }).result === undefined
  ) {
    return metadata;
  }
  return {
    ...metadata,
    review: {
      ...review,
      status: 'stale',
    },
  };
};
