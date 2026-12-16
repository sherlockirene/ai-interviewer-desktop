import { createI18nTextProxy } from 'i18n/proxyText';
import { createPortal } from 'react-dom';
import { InterviewerFloatingQuestionAssistant } from './InterviewerFloatingQuestionAssistant';
import type { NextQuestionGenerationIntent } from 'lib/ai/taskSpecs/interviewerReviewTaskSpecs';
import type { NextQuestionDifficulty } from 'lib/ai/taskSpecs/nextQuestionContext';
import type { ReactNode } from 'react';
import type { InterviewerSessionReviewReadyContract } from 'renderer/application/domain/replay/interviewerReview/interviewerSessionReviewV2';
import type {
  InterviewerAssessmentMetadata,
  InterviewerSessionReviewMetadata,
  NextQuestionDraft,
} from 'renderer/application/domain/replay/interviewerReview/types';
import type { DisplayModel } from 'renderer/domain/display/DisplayModel';
import {
  mapInterviewerAssessmentToDisplayModel,
  mapInterviewerSessionReviewToDisplayModel,
} from 'renderer/domain/display/adapters/mapInterviewerReviewToDisplayModel';
import { PrimitivesStructuredInfoCard } from '../interviewContext/PrimitivesStructuredInfoCard';
import { InterviewerSessionReviewDensityMetrics } from '../reviewInsights/InterviewerSessionReviewDensityMetrics';
import { InterviewerSessionReviewInsight } from '../reviewInsights/InterviewerSessionReviewInsight';
import '../reviewInsights/InterviewerSessionReviewDensity.css';
import {
  type ReviewCardHeaderContext,
  ReviewSectionHeader,
  formatReviewCardHeaderContext,
} from '../reviewInsights/ReviewSectionHeader';
import { InterviewerCardAssessmentSection } from './InterviewerCardAssessmentSection';
import { CandidateReviewState } from '../reviewInsights/CandidateReviewState';

const INTERVIEWER_REVIEW_TEXT_FALLBACK = {
  cardTitle: '单题评分',
  nextQuestionTitle: '下一题草稿',
  sessionTitle: '整轮评价',
  empty: '暂无面试官评价',
  assessmentGenerating: '单题评分生成中...',
  assessmentStale: '评分已过期',
  nextQuestionGenerating: '下一题生成中...',
  sessionGenerating: '整轮评价生成中...',
  sessionStale: '部分单题内容已变化，请重新生成',
  assessmentFailed: '单题评分生成失败',
  nextQuestionFailed: '下一题生成失败',
  sessionFailed: '整轮评价生成失败',
  errorCode: '错误码',
  confirmNextQuestion: '确认下一题',
  followUpNextQuestion: '追问',
  regenerateNextQuestion: '换题',
  retryNextQuestion: '重新生成题目',
  cancelNextQuestion: '取消换题',
} as const;

const INTERVIEWER_REVIEW_TEXT = createI18nTextProxy(
  'interview',
  'interviewerReview',
  INTERVIEWER_REVIEW_TEXT_FALLBACK
);

/** v2 高保真整轮组件不使用旧结构化字段，但保留兼容参数。 */
const EMPTY_SESSION_DISPLAY_MODEL: DisplayModel = {
  theme: 'neutral',
  sections: [],
};

/** 判断持久化结果是否为整轮评分 v2 生产契约。 */
const isSessionReviewV2 = (
  /** 可能为历史 v1 或当前 v2 的整轮结果。 */
  result: NonNullable<InterviewerSessionReviewMetadata['result']>
): result is InterviewerSessionReviewReadyContract =>
  'contractVersion' in result && result.contractVersion === 2;

export type InterviewerReviewPanelProps = {
  /** 当前卡片的面试官单题评分；来源于 card.metadata.interviewerAssessment。 */
  assessment?: InterviewerAssessmentMetadata;
  /** 当前问题的题号与标题，仅用于标题区滚动定位。 */
  cardContext?: ReviewCardHeaderContext;
  /** 面试官模式下一题草稿；来源于 card.metadata.nextQuestionDraft。 */
  nextQuestionDraft?: NextQuestionDraft;
  /** 面试官模式整轮候选人评价；来源于 session.metadata.interviewerReview。 */
  sessionReview?: InterviewerSessionReviewMetadata;
  /** 是否展示当前卡片评分和下一题草稿。 */
  showCardSection?: boolean;
  /** 是否展示整轮候选人评价。 */
  showSessionSection?: boolean;
  /** 当前卡片评分标题右侧动作，例如重新生成。 */
  cardHeaderAction?: ReactNode;
  /** 整轮评价标题右侧动作，例如重新生成。 */
  sessionHeaderAction?: ReactNode;
  /** 用户确认下一题草稿后创建下一张卡片。 */
  onConfirmNextQuestion?: () => void;
  /** 用户选择追问或换题后，重新生成对应下一题草稿。 */
  onRegenerateNextQuestion?: (
    /** 用户选择的草稿生成方向。 */
    nextQuestionIntent: NextQuestionGenerationIntent,
    /** 出题使用的难度。 */
    difficulty?: NextQuestionDifficulty
  ) => void;
  /** 取消当前正在执行的下一题换题请求。 */
  onCancelNextQuestion?: () => void;
};

const ErrorText = ({
  message,
  code,
  fallback,
}: {
  /** 可展示的安全错误信息。 */
  message?: string;
  /** 稳定错误码，用于与诊断日志关联。 */
  code?: string;
  /** 没有错误信息时的默认文案。 */
  fallback: string;
}) => (
  <div className="mt-2">
    <p className="text-xs text-[var(--ui-status-error)]">
      {message ?? fallback}
    </p>
    <p
      data-interviewer-review-error-code
      className="mt-1 select-text text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-subtle)]"
    >
      {`${INTERVIEWER_REVIEW_TEXT.errorCode}：${code ?? 'provider_error'}`}
    </p>
  </div>
);

export const InterviewerReviewPanel = ({
  assessment,
  cardContext,
  nextQuestionDraft,
  sessionReview,
  showCardSection = true,
  showSessionSection = true,
  cardHeaderAction,
  sessionHeaderAction,
  onConfirmNextQuestion,
  onRegenerateNextQuestion,
  onCancelNextQuestion,
}: InterviewerReviewPanelProps) => {
  const hasNextQuestion = showCardSection && Boolean(nextQuestionDraft);
  const sessionV2Result =
    sessionReview?.result && isSessionReviewV2(sessionReview.result)
      ? sessionReview.result
      : undefined;
  const sessionV1Result =
    sessionReview?.result && !isSessionReviewV2(sessionReview.result)
      ? sessionReview.result
      : undefined;

  if (!showCardSection && !showSessionSection && !hasNextQuestion) return null;

  return (
    <section className="border-t border-[var(--ui-border)] pt-3">
      {showCardSection && assessment?.version === 2 ? (
        <InterviewerCardAssessmentSection
          assessment={assessment}
          cardContext={cardContext}
          cardHeaderAction={cardHeaderAction}
          nextQuestionDraft={nextQuestionDraft}
          onCancelNextQuestion={onCancelNextQuestion}
          onConfirmNextQuestion={onConfirmNextQuestion}
          onRegenerateNextQuestion={onRegenerateNextQuestion}
        />
      ) : showCardSection ? (
        <div data-interviewer-card-review-section className="grid gap-3">
          <div className="min-w-0">
            {assessment ? (
              <div data-interviewer-card-review-header>
                <ReviewSectionHeader
                  action={cardHeaderAction}
                  context={formatReviewCardHeaderContext(cardContext)}
                  perspective="interviewer"
                  scope="card"
                />
              </div>
            ) : null}
            {assessment?.status === 'stale' ? (
              <p
                data-interviewer-assessment-stale
                className="mt-2 text-xs text-[var(--ui-status-warning)]"
              >
                {INTERVIEWER_REVIEW_TEXT.assessmentStale}
              </p>
            ) : null}
            {assessment?.status === 'generating' ? (
              <p className="mt-2 text-xs text-[var(--ui-status-info)]">
                {INTERVIEWER_REVIEW_TEXT.assessmentGenerating}
              </p>
            ) : assessment?.status === 'error' ? (
              <ErrorText
                message={assessment.error?.message}
                code={assessment.error?.code}
                fallback={INTERVIEWER_REVIEW_TEXT.assessmentFailed}
              />
            ) : assessment?.result ? (
              <div className="mt-2 text-xs text-[var(--ui-text-primary)]">
                <PrimitivesStructuredInfoCard
                  displayModel={mapInterviewerAssessmentToDisplayModel(
                    assessment.result
                  )}
                  emptyState={{
                    title: INTERVIEWER_REVIEW_TEXT.cardTitle,
                    message: INTERVIEWER_REVIEW_TEXT.empty,
                  }}
                />
              </div>
            ) : (
              <CandidateReviewState
                perspective="interviewer"
                state="empty"
                scope="card"
                title={INTERVIEWER_REVIEW_TEXT.cardTitle}
                cardContext={cardContext}
                headerAction={cardHeaderAction}
              />
            )}
          </div>

          {nextQuestionDraft
            ? createPortal(
                <InterviewerFloatingQuestionAssistant
                  key={nextQuestionDraft.sourceCardId}
                  draft={nextQuestionDraft}
                  onRegenerate={onRegenerateNextQuestion}
                  onConfirm={onConfirmNextQuestion}
                  onCancel={onCancelNextQuestion}
                />,
                document.body
              )
            : null}
        </div>
      ) : null}

      {showSessionSection &&
      sessionV2Result &&
      sessionReview?.status !== 'generating' &&
      sessionReview?.status !== 'error' ? (
        <div
          className="min-w-0"
          data-interviewer-session-review-section
          data-round-score-density="production"
        >
          {sessionReview?.status === 'stale' ? (
            <p
              className="mb-2 text-xs text-[var(--ui-status-warning)]"
              data-interviewer-session-review-stale
            >
              {INTERVIEWER_REVIEW_TEXT.sessionStale}
            </p>
          ) : null}
          <InterviewerSessionReviewInsight
            displayModel={EMPTY_SESSION_DISPLAY_MODEL}
            headerAction={sessionHeaderAction}
            decisionOverviewLayout="evidence-bento"
            decisionOverviewRadarHeight={520}
            decisionSummaryVisuals={
              <InterviewerSessionReviewDensityMetrics
                review={sessionV2Result}
              />
            }
            review={sessionV2Result}
            status="ready"
            title={INTERVIEWER_REVIEW_TEXT.sessionTitle}
          />
        </div>
      ) : showSessionSection ? (
        <div data-interviewer-session-review-section className="min-w-0">
          {sessionReview ? (
            <div data-interviewer-session-review-header>
              <ReviewSectionHeader
                action={sessionHeaderAction}
                perspective="interviewer"
                scope="session"
              />
            </div>
          ) : null}
          {sessionReview?.status === 'stale' ? (
            <p
              data-interviewer-session-review-stale
              className="mt-2 text-xs text-[var(--ui-status-warning)]"
            >
              {INTERVIEWER_REVIEW_TEXT.sessionStale}
            </p>
          ) : null}
          {sessionReview?.status === 'generating' ? (
            <p className="mt-2 text-xs text-[var(--ui-status-info)]">
              {INTERVIEWER_REVIEW_TEXT.sessionGenerating}
            </p>
          ) : sessionReview?.status === 'error' ? (
            <ErrorText
              message={sessionReview.error?.message}
              code={sessionReview.error?.code}
              fallback={INTERVIEWER_REVIEW_TEXT.sessionFailed}
            />
          ) : sessionV1Result ? (
            <div className="mt-2 text-xs text-[var(--ui-text-primary)]">
              <PrimitivesStructuredInfoCard
                displayModel={mapInterviewerSessionReviewToDisplayModel(
                  sessionV1Result
                )}
                emptyState={{
                  title: INTERVIEWER_REVIEW_TEXT.sessionTitle,
                  message: INTERVIEWER_REVIEW_TEXT.empty,
                }}
              />
            </div>
          ) : (
            <CandidateReviewState
              perspective="interviewer"
              state="empty"
              scope="session"
              title={INTERVIEWER_REVIEW_TEXT.sessionTitle}
              headerAction={sessionHeaderAction}
            />
          )}
        </div>
      ) : null}
    </section>
  );
};
