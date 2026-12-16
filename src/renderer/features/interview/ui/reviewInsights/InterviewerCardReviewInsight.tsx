// 面试官单题评分与下一题草稿的纯视觉组合组件。
import { createI18nTextProxy } from 'i18n/proxyText';
import React, { type ReactNode } from 'react';
import type { NextQuestionDraftQuality } from 'renderer/application/domain/replay/interviewerReview/nextQuestionDraftQuality';
import type { DisplayModel } from 'renderer/domain/display/DisplayModel';
import {
  InterviewerNextQuestionCard,
  type InterviewerNextQuestionDraftContent,
  type InterviewerNextQuestionVisualStatus,
} from '../interviewerReview/InterviewerNextQuestionCard';
import {
  InterviewerAssessmentSignals,
  type InterviewerAssessmentSignalsProps,
} from './InterviewerAssessmentSignals';
import { InterviewerCardScoreOverview } from './InterviewerCardScoreOverview';
import {
  InterviewerDimensionWorkspace,
  type InterviewerDimensionWorkspaceDetail,
} from './InterviewerDimensionWorkspace';
import { ReviewDataProvenance } from './ReviewDataProvenance';
import {
  type ReviewInsightIncompleteState,
  ReviewInsightSurface,
  type ReviewInsightVisualStatus,
} from './ReviewInsightSurface';
import {
  type ReviewCardHeaderContext,
  ReviewSectionHeader,
  formatReviewCardHeaderContext,
} from './ReviewSectionHeader';
import {
  SingleCardInsightDetails,
  type SingleCardInsightDetailsProps,
} from './SingleCardInsightDetails';
import { SingleCardMissingSection } from './SingleCardMissingSection';
import { SingleCardResultCompleteness } from './SingleCardResultCompleteness';
import './interviewerCardReviewLayout.css';

type InterviewerDimensionId =
  | 'relevance'
  | 'reliability'
  | 'coverage'
  | 'substantiation'
  | 'clarity';

/** 面试官单题 ready 的正式评分数据。 */
export interface InterviewerCardReadyAssessment {
  /** 模型可能仅返回部分有效维度，缺失维度不得补零。 */
  dimensions: Partial<
    Record<
      InterviewerDimensionId,
      {
        score: number;
        evidence: string;
        detail: InterviewerDimensionWorkspaceDetail;
      }
    >
  >;
  summary: string;
  competencySignals: InterviewerAssessmentSignalsProps['competencySignals'];
  riskFlags: string[];
  suggestedDecision: InterviewerAssessmentSignalsProps['decision']['action'];
  decisionRationale: string;
}

/** 面试官单题评分的展示参数。 */
export interface InterviewerCardReviewInsightProps
  extends Partial<SingleCardInsightDetailsProps>,
    Partial<InterviewerAssessmentSignalsProps> {
  /** 评分详情使用的通用展示模型。 */
  assessmentModel: DisplayModel;
  /** 单题评分的纯视觉状态。 */
  assessmentStatus: ReviewInsightVisualStatus;
  /** 部分评分的缺失类型与可选完整度。 */
  incompleteState?: ReviewInsightIncompleteState;
  /** 无实际回答时的安全说明。 */
  emptyMessage?: string;
  /** 评分生成失败时的安全错误信息。 */
  assessmentErrorMessage?: string;
  /** 重新评分或取消评分等既有标题操作。 */
  headerAction?: ReactNode;
  /** 置于评分详情前的完整下一题草稿。 */
  nextQuestionDraft?: InterviewerNextQuestionDraftContent;
  /** 下一题已在独立浮层展示时隐藏内嵌草稿。 */
  hideNextQuestion?: boolean;
  /** 确认、换题、取消或重试等既有操作插槽。 */
  nextQuestionAction?: ReactNode;
  /** 下一题草稿的 generating、ready 或 error 视觉状态。 */
  nextQuestionStatus?: InterviewerNextQuestionVisualStatus;
  /** 草稿结构与明显信息量的透明判定，不代表内容正确性。 */
  nextQuestionQuality?: NextQuestionDraftQuality;
  /** 下一题生成失败时展示的安全错误信息。 */
  nextQuestionErrorMessage?: string;
  /** 向用户展示的评分标题。 */
  title: string;
  /** 当前问题的题号与标题，用于长页面滚动定位。 */
  cardContext?: ReviewCardHeaderContext;
  /** 新版 ready 视图使用的维度级评分结果。 */
  assessmentOutput?: InterviewerCardReadyAssessment;
  /** 客户端确定性派生的总分和档位。 */
  derived?: { totalScore?: number; scoreBand: string };
  /** 返回不完整时需要在原位置提示的 Ready 区块。 */
  missingSections?: Array<'overview' | 'dimension-detail' | 'decision-signals'>;
}

const DIMENSIONS_TEXT = createI18nTextProxy(
  'interview',
  'reviewInsights.dimensions',
  {
    relevance: '切题度',
    reliability: '可靠性',
    coverage: '完整度',
    substantiation: '说服力',
    clarity: '清晰度',
  }
);

const getDimensions = (): Array<{
  id: InterviewerDimensionId;
  label: string;
  weight: number;
}> => [
  { id: 'relevance', label: DIMENSIONS_TEXT.relevance, weight: 15 },
  { id: 'reliability', label: DIMENSIONS_TEXT.reliability, weight: 30 },
  { id: 'coverage', label: DIMENSIONS_TEXT.coverage, weight: 20 },
  {
    id: 'substantiation',
    label: DIMENSIONS_TEXT.substantiation,
    weight: 20,
  },
  { id: 'clarity', label: DIMENSIONS_TEXT.clarity, weight: 15 },
];

/** 将关键的下一题草稿固定放在评分详情之前。 */
export const InterviewerCardReviewInsight = ({
  assessmentModel,
  assessmentStatus,
  incompleteState,
  emptyMessage,
  assessmentErrorMessage,
  headerAction,
  nextQuestionDraft,
  hideNextQuestion = false,
  nextQuestionAction,
  nextQuestionStatus = 'ready',
  nextQuestionQuality,
  nextQuestionErrorMessage,
  dimensionEvidence = [],
  competencySignals = [],
  decision,
  riskFlags = [],
  title,
  cardContext,
  assessmentOutput,
  derived,
  missingSections = [],
}: InterviewerCardReviewInsightProps) => {
  const dimensions = getDimensions();
  const [activeDimensionId, setActiveDimensionId] =
    React.useState<InterviewerDimensionId>('substantiation');

  if (assessmentOutput && derived) {
    const completeness = incompleteState?.completeness ?? 100;
    const defaultDimensionId = dimensions.find(
      item => assessmentOutput.dimensions[item.id]
    )?.id;
    const safeActiveDimensionId = Object.hasOwn(
      assessmentOutput.dimensions,
      activeDimensionId
    )
      ? activeDimensionId
      : (defaultDimensionId ?? 'substantiation');
    const active = assessmentOutput.dimensions[safeActiveDimensionId];
    const activeWeight = dimensions.find(
      item => item.id === safeActiveDimensionId
    )?.weight;
    const activeOpportunity =
      typeof active?.score === 'number' && typeof activeWeight === 'number'
        ? (activeWeight * (100 - active.score)) / 100
        : undefined;
    return (
      <section
        className="min-w-0 space-y-3"
        data-interviewer-card-ready-review
        data-review-insight-surface
      >
        <ReviewSectionHeader
          action={headerAction}
          context={formatReviewCardHeaderContext(cardContext)}
          metadata={
            <SingleCardResultCompleteness
              completeness={completeness}
              status={assessmentStatus}
            />
          }
          perspective="interviewer"
          scope="card"
          status={assessmentStatus}
        />
        <ReviewDataProvenance scope="card" />
        <p
          className="text-xs leading-5 text-[var(--ui-text-secondary)]"
          data-review-narrative-summary
        >
          {assessmentOutput.summary}
        </p>
        {!hideNextQuestion && <InterviewerNextQuestionCard
          actions={nextQuestionAction}
          draft={nextQuestionDraft}
          errorMessage={nextQuestionErrorMessage}
          quality={nextQuestionQuality}
          status={nextQuestionStatus}
          title={INTERVIEWER_CARD_TEXT.nextQuestionTitle}
        />}
        <div data-interviewer-review-bento>
          <div data-interviewer-bento-item="score-overview">
            {missingSections.includes('overview') ? (
              <SingleCardMissingSection
                message={INTERVIEWER_CARD_TEXT.missing.overviewMessage}
                section="overview"
                title={INTERVIEWER_CARD_TEXT.missing.overviewTitle}
              />
            ) : (
              <InterviewerCardScoreOverview
                activeDimensionId={safeActiveDimensionId}
                activeGuidance={active?.detail.followUpProbe ?? ''}
                activeOpportunity={activeOpportunity}
                dimensions={dimensions.map(item => ({
                  ...item,
                  score: assessmentOutput.dimensions[item.id]?.score,
                }))}
                onDimensionSelect={id => {
                  if (
                    assessmentOutput.dimensions[id as InterviewerDimensionId]
                  ) {
                    setActiveDimensionId(id as InterviewerDimensionId);
                  }
                }}
                totalScore={derived.totalScore}
              />
            )}
          </div>
          <div
            data-interviewer-bento-item="support-stack"
            data-interviewer-review-support-stack
          >
            <div data-interviewer-bento-item="dimension-workspace">
              {missingSections.includes('dimension-detail') || !active ? (
                <SingleCardMissingSection
                  message={INTERVIEWER_CARD_TEXT.missing.dimensionMessage}
                  section="dimension-detail"
                  title={INTERVIEWER_CARD_TEXT.missing.dimensionTitle}
                />
              ) : (
                <InterviewerDimensionWorkspace
                  detail={active.detail}
                  evidence={active.evidence}
                  label={
                    dimensions.find(item => item.id === safeActiveDimensionId)
                      ?.label ?? ''
                  }
                />
              )}
            </div>
            <div data-interviewer-bento-item="assessment-signals">
              {missingSections.includes('decision-signals') ? (
                <SingleCardMissingSection
                  message={INTERVIEWER_CARD_TEXT.missing.decisionMessage}
                  section="decision-signals"
                  title={INTERVIEWER_CARD_TEXT.missing.decisionTitle}
                />
              ) : (
                <InterviewerAssessmentSignals
                  competencySignals={assessmentOutput.competencySignals}
                  decision={{
                    action: assessmentOutput.suggestedDecision,
                    rationale: assessmentOutput.decisionRationale,
                  }}
                  riskFlags={assessmentOutput.riskFlags}
                />
              )}
            </div>
          </div>
        </div>
      </section>
    );
  }

  const showNextQuestion = !hideNextQuestion && (
    nextQuestionStatus !== 'ready' ||
    Boolean(nextQuestionDraft) ||
    Boolean(nextQuestionAction) ||
    Boolean(nextQuestionErrorMessage));

  return (
    <ReviewInsightSurface
      detailTestId="assessment"
      displayModel={assessmentModel}
      emptyMessage={emptyMessage}
      errorMessage={assessmentErrorMessage}
      headerAction={headerAction}
      incompleteState={incompleteState}
      priorityContent={
        showNextQuestion ? (
          <InterviewerNextQuestionCard
            actions={nextQuestionAction}
            draft={nextQuestionDraft}
            errorMessage={nextQuestionErrorMessage}
            quality={nextQuestionQuality}
            status={nextQuestionStatus}
            title={INTERVIEWER_CARD_TEXT.nextQuestionTitle}
          />
        ) : undefined
      }
      sectionHeader={{
        context: formatReviewCardHeaderContext(cardContext),
        perspective: 'interviewer',
        scope: 'card',
      }}
      status={assessmentStatus}
      supportingContent={
        <div className="space-y-2.5">
          <SingleCardInsightDetails dimensionEvidence={dimensionEvidence} />
          {decision ? (
            <InterviewerAssessmentSignals
              competencySignals={competencySignals}
              decision={decision}
              riskFlags={riskFlags}
            />
          ) : null}
        </div>
      }
      title={title}
    />
  );
};

const INTERVIEWER_CARD_TEXT = createI18nTextProxy(
  'interview',
  'reviewInsights.singleCard.interviewer',
  {
    nextQuestionTitle: '下一题草稿',
    missing: {
      overviewTitle: '结果概览暂不完整',
      overviewMessage:
        '模型未返回足够的维度分值，暂时无法可靠生成总分与概览图表。若不满意，可更换更强模型重新生成。',
      dimensionTitle: '维度评分依据暂不完整',
      dimensionMessage:
        '模型未完整返回该维度的评分依据与追问建议。若不满意，可更换更强模型重新生成。',
      decisionTitle: '决策信号暂不完整',
      decisionMessage:
        '模型未完整返回岗位能力信号、风险与决策建议。若不满意，可更换更强模型重新生成。',
    },
  }
);
