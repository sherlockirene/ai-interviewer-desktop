// 将面试官单题 v2 metadata 接入已验收的五维评分与下一题视觉。

import type { NextQuestionGenerationIntent } from 'lib/ai/taskSpecs/interviewerReviewTaskSpecs';
import type { NextQuestionDifficulty } from 'lib/ai/taskSpecs/nextQuestionContext';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { InterviewerFloatingQuestionAssistant } from './InterviewerFloatingQuestionAssistant';
import {
  type NextQuestionDraftQuality,
  assessNextQuestionDraftQuality,
} from 'renderer/application/domain/replay/interviewerReview/nextQuestionDraftQuality';
import type {
  InterviewerAssessmentMetadata,
  NextQuestionDraft,
} from 'renderer/application/domain/replay/interviewerReview/types';
import {
  mapInterviewerAssessmentToDisplayModel,
  mapInterviewerAssessmentToInsight,
} from 'renderer/domain/display/adapters/mapInterviewerReviewToDisplayModel';
import { InterviewerCardReviewInsight } from '../reviewInsights';
import {
  REVIEW_ACTION_BUTTON_CLASS,
  REVIEW_ACTION_SECONDARY_BUTTON_CLASS,
} from '../reviewInsights/ReviewRecoveryActions';
import type { ReviewCardHeaderContext } from '../reviewInsights/ReviewSectionHeader';

/** 新版单题评分分区的业务状态和既有操作。 */
export interface InterviewerCardAssessmentSectionProps {
  /** 当前卡片的 v2 单题评分 metadata。 */
  assessment: InterviewerAssessmentMetadata;
  /** 当前问题的题号与标题，仅用于标题区滚动定位。 */
  cardContext?: ReviewCardHeaderContext;
  /** 与评分同卡持久化的下一题草稿。 */
  nextQuestionDraft?: NextQuestionDraft;
  /** 重新评分或取消评分等既有标题操作。 */
  cardHeaderAction?: ReactNode;
  /** 用户确认草稿并创建下一张卡。 */
  onConfirmNextQuestion?: () => void;
  /** 用户选择追问或换题后生成对应草稿。 */
  onRegenerateNextQuestion?: (
    /** 本次草稿必须遵循的生成方向。 */
    nextQuestionIntent: NextQuestionGenerationIntent,
    /** 用户选择的面试难度。 */
    difficulty?: NextQuestionDifficulty
  ) => void;
  /** 用户取消正在执行的独立换题请求。 */
  onCancelNextQuestion?: () => void;
}

const CARD_TEXT = {
  cancelQuestion: '取消生成',
  confirmQuestion: '确认下一题',
  missingNextQuestion: '下一题草稿不完整，可选择追问或换题重新生成。',
  followUpQuestion: '追问',
  regenerateQuestion: '换题',
  title: '单题评分',
};

const buildIntentActions = (
  /** 按用户选择生成追问或换题草稿。 */ onRegenerate:
    | ((nextQuestionIntent: NextQuestionGenerationIntent) => void)
    | undefined,
  /** Ready 草稿才允许显示最终确认。 */ onConfirm?: () => void
): ReactNode => (
  <>
    <button
      className={REVIEW_ACTION_SECONDARY_BUTTON_CLASS}
      data-interviewer-generate-follow-up
      onClick={() => onRegenerate?.('follow_up')}
      type="button"
    >
      {CARD_TEXT.followUpQuestion}
    </button>
    <button
      className={REVIEW_ACTION_SECONDARY_BUTTON_CLASS}
      data-interviewer-change-topic
      data-interviewer-regenerate-next-question
      onClick={() => onRegenerate?.('change_topic')}
      type="button"
    >
      {CARD_TEXT.regenerateQuestion}
    </button>
    {onConfirm ? (
      <button
        className={REVIEW_ACTION_BUTTON_CLASS}
        data-interviewer-confirm-next-question
        onClick={onConfirm}
        type="button"
      >
        {CARD_TEXT.confirmQuestion}
      </button>
    ) : null}
  </>
);

const formatSafeError = (
  /** 可展示的安全错误消息。 */ message: string | undefined,
  /** 与 debug 日志关联的稳定错误码。 */ code: string | undefined
): string | undefined => {
  if (!message && !code) return undefined;
  return `${message ?? '生成失败'}（${code ?? 'provider_error'}）`;
};

/** 渲染下一题确认、换题、取消和错误重试操作，不改变既有回调语义。 */
const buildNextQuestionAction = (
  /** 当前下一题草稿状态。 */ draft: NextQuestionDraft | undefined,
  /** 草稿结构和明显信息量的透明判定。 */ quality:
    | NextQuestionDraftQuality
    | undefined,
  /** 没有草稿时是否允许独立重试。 */ canRetryMissingDraft: boolean,
  /** 确认下一题回调。 */ onConfirm: (() => void) | undefined,
  /** 按用户选择重新生成下一题回调。 */ onRegenerate:
    | ((nextQuestionIntent: NextQuestionGenerationIntent) => void)
    | undefined,
  /** 取消下一题生成回调。 */ onCancel: (() => void) | undefined
): ReactNode => {
  if (draft?.status === 'generating') {
    return (
      <button
        className={REVIEW_ACTION_SECONDARY_BUTTON_CLASS}
        data-interviewer-next-question-cancel
        onClick={onCancel}
        type="button"
      >
        {CARD_TEXT.cancelQuestion}
      </button>
    );
  }
  if (draft?.status === 'error') {
    return draft.error?.retryable ? buildIntentActions(onRegenerate) : null;
  }
  if (!draft) {
    return canRetryMissingDraft ? buildIntentActions(onRegenerate) : null;
  }
  if (draft.status === 'confirmed') {
    return buildIntentActions(onRegenerate, onConfirm);
  }
  if (draft?.status !== 'ready') return null;
  if (quality?.level === 'missing') {
    return buildIntentActions(onRegenerate);
  }
  return buildIntentActions(onRegenerate, onConfirm);
};

/** 将单题评分和下一题草稿组合为紧凑、可降级的生产视图。 */
export const InterviewerCardAssessmentSection = ({
  assessment,
  cardContext,
  nextQuestionDraft,
  cardHeaderAction,
  onConfirmNextQuestion,
  onRegenerateNextQuestion,
  onCancelNextQuestion,
}: InterviewerCardAssessmentSectionProps) => {
  const insight = mapInterviewerAssessmentToInsight(assessment);
  const result = assessment.result;
  const nextQuestionQuality =
    nextQuestionDraft?.status === 'ready' ||
    nextQuestionDraft?.status === 'confirmed'
      ? assessNextQuestionDraftQuality(nextQuestionDraft)
      : undefined;
  const nextQuestionContent =
    (nextQuestionDraft?.status === 'ready' ||
      nextQuestionDraft?.status === 'confirmed') &&
    nextQuestionDraft.questionText &&
    nextQuestionDraft.rationale !== undefined &&
    nextQuestionDraft.evaluationFocus?.length &&
    nextQuestionDraft.difficulty &&
    nextQuestionDraft.referenceAnswer
      ? {
          questionText: nextQuestionDraft.questionText,
          rationale: nextQuestionDraft.rationale,
          evaluationFocus: nextQuestionDraft.evaluationFocus,
          difficulty: nextQuestionDraft.difficulty,
          referenceAnswer: nextQuestionDraft.referenceAnswer,
        }
      : undefined;
  const canRetryMissingDraft =
    assessment.status === 'ready' || assessment.status === 'stale';
  const nextQuestionStatus =
    nextQuestionQuality?.level === 'missing'
      ? 'error'
      : (nextQuestionDraft?.status ??
        (canRetryMissingDraft ? 'error' : 'ready'));
  const missingDimensionDetail = insight
    ? Object.values(insight.assessment.dimensions).every(
        dimension =>
          !dimension?.detail.positiveObservation &&
          !dimension?.detail.concern &&
          !dimension?.detail.followUpProbe &&
          !dimension?.detail.scoreRationale
      )
    : false;
  const missingDecisionSignals = insight
    ? insight.assessment.competencySignals.length === 0 &&
      !insight.assessment.decisionRationale
    : false;
  const visualStatus = insight
    ? insight.status === 'stale'
      ? 'stale'
      : insight.scoringCompleteness < 100 || insight.insightCompleteness < 100
        ? 'partial'
        : 'ready'
    : assessment.status === 'generating'
      ? 'generating'
      : assessment.status === 'error'
        ? 'error'
        : 'partial';

  return (
    <div className="min-w-0" data-interviewer-card-review-section>
      <InterviewerCardReviewInsight
        hideNextQuestion
        assessmentErrorMessage={formatSafeError(
          assessment.error?.message,
          assessment.error?.code
        )}
        assessmentModel={mapInterviewerAssessmentToDisplayModel(
          result ?? {
            correctness: 'unknown',
            summary: '',
            strengths: [],
            weaknesses: [],
            gapAnalysis: '',
            followUpAdvice: [],
            capabilityScores: [],
            riskFlags: [],
            suggestedDecision: 'follow_up',
          }
        )}
        assessmentOutput={insight?.assessment}
        assessmentStatus={visualStatus}
        cardContext={cardContext}
        derived={insight?.derived}
        headerAction={cardHeaderAction}
        incompleteState={
          insight
            ? {
                completeness: insight.insightCompleteness,
                kind: insight.scoringCompleteness < 100 ? 'scoring' : 'insight',
              }
            : undefined
        }
        missingSections={[
          ...(missingDimensionDetail ? (['dimension-detail'] as const) : []),
          ...(missingDecisionSignals ? (['decision-signals'] as const) : []),
        ]}
        nextQuestionAction={buildNextQuestionAction(
          nextQuestionDraft,
          nextQuestionQuality,
          canRetryMissingDraft,
          onConfirmNextQuestion,
          onRegenerateNextQuestion,
          onCancelNextQuestion
        )}
        nextQuestionDraft={nextQuestionContent}
        nextQuestionErrorMessage={
          nextQuestionDraft?.status === 'error' || canRetryMissingDraft
            ? (formatSafeError(
                nextQuestionDraft?.error?.message,
                nextQuestionDraft?.error?.code
              ) ?? CARD_TEXT.missingNextQuestion)
            : undefined
        }
        nextQuestionQuality={nextQuestionQuality}
        nextQuestionStatus={nextQuestionStatus}
        title={CARD_TEXT.title}
      />
      {(nextQuestionDraft || assessment.status === 'ready' || assessment.status === 'stale') && createPortal(
        <InterviewerFloatingQuestionAssistant
          key={nextQuestionDraft?.sourceCardId ?? cardContext?.questionTitle ?? 'missing'}
          draft={nextQuestionDraft}
          canConfirm={nextQuestionQuality?.level !== 'missing'}
          onCancel={onCancelNextQuestion}
          onConfirm={onConfirmNextQuestion}
          onRegenerate={onRegenerateNextQuestion}
        />,
        document.body
      )}
    </div>
  );
};
