// 将上次进程遗留的 generating 状态恢复为可重试终态。
import {
  readInterviewerAssessment,
  readInterviewerSessionReview,
  readNextQuestionDraft,
  writeInterviewerAssessmentError,
  writeInterviewerSessionReviewError,
  writeNextQuestionDraftError,
} from './interviewerReview/interviewerReviewMetadata';

type RecoveryResult = {
  metadata: Record<string, unknown>;
  changed: boolean;
};

const INTERRUPTED_ERROR = {
  code: 'generation_interrupted',
  message: '上次生成因程序退出或中断而未完成，请重试。',
  retryable: true,
} as const;

/** 恢复卡片级复盘、评分和下一题草稿的遗留生成态。 */
export const recoverInterruptedCardMetadata = (
  metadata: Record<string, unknown> | undefined,
  now: number
): RecoveryResult => {
  let next = { ...(metadata ?? {}) };
  let changed = false;
  const review = next.review;
  const reviewRecord =
    review && typeof review === 'object'
      ? (review as Record<string, unknown>)
      : undefined;
  const reviewAttempt =
    reviewRecord?.attempt && typeof reviewRecord.attempt === 'object'
      ? (reviewRecord.attempt as Record<string, unknown>)
      : undefined;
  const reviewStatus = reviewRecord?.status;
  const previousStatus =
    reviewStatus === 'generating' &&
    (reviewAttempt?.previousStatus === 'ready' ||
      reviewAttempt?.previousStatus === 'stale')
      ? reviewAttempt.previousStatus
      : reviewStatus === 'ready' || reviewStatus === 'stale'
        ? reviewStatus
        : undefined;
  const reviewHasCanonicalResult = previousStatus !== undefined;
  /** 中文：恢复后保留本次尝试的输入和错误，供 UI 展示重试上下文。 */
  const interruptedReviewAttempt = {
    ...(reviewAttempt ?? {}),
    status: 'error',
    error: INTERRUPTED_ERROR,
  };
  if (
    reviewRecord &&
    (reviewStatus === 'generating' || reviewAttempt?.status === 'generating')
  ) {
    next.review =
      reviewHasCanonicalResult && reviewRecord
        ? {
            ...reviewRecord,
            status: previousStatus,
            ...(typeof reviewAttempt?.previousInputHash === 'string'
              ? { inputHash: reviewAttempt.previousInputHash }
              : {}),
            ...(reviewAttempt?.previousInputCompleteness
              ? {
                  inputCompleteness: reviewAttempt.previousInputCompleteness,
                }
              : {}),
            attempt: interruptedReviewAttempt,
          }
        : {
            ...reviewRecord,
            status: 'error',
            generatedAt: now,
            error: INTERRUPTED_ERROR,
            attempt: interruptedReviewAttempt,
          };
    changed = true;
  }

  if (readInterviewerAssessment(next)?.status === 'generating') {
    next = writeInterviewerAssessmentError(next, INTERRUPTED_ERROR, now);
    changed = true;
  }

  const draft = readNextQuestionDraft(next);
  if (draft?.status === 'generating') {
    next = writeNextQuestionDraftError(next, {
      sourceCardId: draft.sourceCardId,
      error: INTERRUPTED_ERROR,
      now,
    });
    changed = true;
  }

  return { metadata: next, changed };
};

/** 恢复会话级面试者复盘和面试官整轮评价的遗留生成态。 */
export const recoverInterruptedSessionMetadata = (
  metadata: Record<string, unknown> | undefined,
  now: number
): RecoveryResult => {
  let next = { ...(metadata ?? {}) };
  let changed = false;
  const review = next.review;
  const reviewRecord =
    review && typeof review === 'object'
      ? (review as Record<string, unknown>)
      : undefined;
  const reviewAttempt =
    reviewRecord?.attempt && typeof reviewRecord.attempt === 'object'
      ? (reviewRecord.attempt as Record<string, unknown>)
      : undefined;
  const reviewStatus = reviewRecord?.status;
  const previousStatus =
    reviewStatus === 'generating' &&
    (reviewAttempt?.previousStatus === 'ready' ||
      reviewAttempt?.previousStatus === 'stale')
      ? reviewAttempt.previousStatus
      : reviewStatus === 'ready' || reviewStatus === 'stale'
        ? reviewStatus
        : undefined;
  const reviewHasCanonicalResult =
    reviewRecord?.result !== undefined && previousStatus !== undefined;
  /** 中文：恢复后保留整轮尝试的输入和错误，供 UI 展示重试上下文。 */
  const interruptedReviewAttempt = {
    ...(reviewAttempt ?? {}),
    status: 'error',
    error: INTERRUPTED_ERROR,
  };
  if (
    reviewRecord &&
    (reviewStatus === 'generating' || reviewAttempt?.status === 'generating')
  ) {
    next.review =
      reviewHasCanonicalResult && reviewRecord
        ? {
            ...reviewRecord,
            status: previousStatus,
            attempt: interruptedReviewAttempt,
          }
        : {
            ...reviewRecord,
            status: 'error',
            generatedAt: now,
            error: INTERRUPTED_ERROR,
            attempt: interruptedReviewAttempt,
          };
    changed = true;
  }

  const interviewerReview = readInterviewerSessionReview(next);
  if (interviewerReview?.status === 'generating') {
    next = writeInterviewerSessionReviewError(next, {
      assessedCardIds: interviewerReview.assessedCardIds,
      unassessedCardIds: interviewerReview.unassessedCardIds,
      error: INTERRUPTED_ERROR,
      now,
    });
    changed = true;
  }

  return { metadata: next, changed };
};
