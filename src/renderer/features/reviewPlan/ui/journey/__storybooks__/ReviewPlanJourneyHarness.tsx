// 仅供 Storybook 验收关键页面联动的本地协调器，不连接真实路由或业务服务。
import { ArrowLeft, BookOpenCheck, ClipboardCheck, Home } from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  CardGrowthDisplayModel,
  PlanAdjustmentDisplayModel,
  PracticeCardDisplayModel,
  ReviewDirectionSectionDisplayModel,
  ReviewPlanOverviewDisplayModel,
} from '../../../model/reviewPlanDisplayModels';
import { buildReviewPlanOverviewViewState } from '../../../model/reviewPlanOverviewViewState';
import {
  PlanAdjustmentRecovery,
  type PlanAdjustmentRecoveryStatus,
} from '../../adjustment/PlanAdjustmentRecovery';
import { PlanAdjustmentSummary } from '../../adjustment/PlanAdjustmentSummary';
import { PlanChangeApproval } from '../../adjustment/PlanChangeApproval';
import { PlanDestinationDialog } from '../../directions/PlanDestinationDialog';
import { ReviewDirectionSection } from '../../directions/ReviewDirectionSection';
import { CardGrowthDetail } from '../../growth/CardGrowthDetail';
import { ReviewPlanOverview } from '../../overview/ReviewPlanOverview';

/** 联动 Story 的入口来源。 */
export type ReviewPlanJourneyEntrySource = 'session_review' | 'review_center';

/** 联动 Story 中可切换的页面。 */
type ReviewPlanJourneyPage =
  | 'directions'
  | 'overview'
  | 'practice'
  | 'growth'
  | 'adjustment';

/** 联动 Story 参数；所有页面数据均由既有展示模型提供。 */
export interface ReviewPlanJourneyHarnessProps {
  /** 首次进入联动预览的产品入口。 */
  entrySource: ReviewPlanJourneyEntrySource;
  /** 整轮复盘结束后的方向建议展示模型。 */
  directionModel: ReviewDirectionSectionDisplayModel;
  /** 计划总览展示模型。 */
  overviewModel: ReviewPlanOverviewDisplayModel;
  /** 尚未揭晓答案时的专注复习展示模型。 */
  practiceModel: PracticeCardDisplayModel;
  /** 揭晓后或从总览打开卡片时的成长详情展示模型。 */
  growthModel: CardGrowthDisplayModel;
  /** 最近一次计划调整的展示模型。 */
  adjustmentModel: PlanAdjustmentDisplayModel;
}

const PAGE_LABEL: Record<ReviewPlanJourneyPage, string> = {
  directions: '整轮复盘 · 复习方向',
  overview: '复习计划总览',
  practice: '专注复习',
  growth: '卡片成长详情',
  adjustment: '计划调整详情',
};

/** 把指定 Practice 状态放入成长详情外壳，保持一题一卡的同一真相源。 */
const withPractice = (
  /** 成长详情聚合模型。 */ growth: CardGrowthDisplayModel,
  /** 当前页面需要展示的 Practice 状态。 */ practice: PracticeCardDisplayModel
): CardGrowthDisplayModel => ({ ...growth, practice });

/** 在 Story 内协调已验收页面，不模拟 AI、STT、数据库或真实路由。 */
export const ReviewPlanJourneyHarness = (
  /** 联动展示数据与初始入口。 */ {
    entrySource,
    directionModel,
    overviewModel,
    practiceModel,
    growthModel,
    adjustmentModel,
  }: ReviewPlanJourneyHarnessProps
) => {
  const [page, setPage] = useState<ReviewPlanJourneyPage>(
    entrySource === 'session_review' ? 'directions' : 'overview'
  );
  const [selectedDirectionId, setSelectedDirectionId] = useState<string>();
  const [activeGrowthModel, setActiveGrowthModel] =
    useState<CardGrowthDisplayModel>(growthModel);

  useEffect(() => {
    setPage(entrySource === 'session_review' ? 'directions' : 'overview');
    setSelectedDirectionId(undefined);
    setActiveGrowthModel(growthModel);
  }, [entrySource, growthModel]);

  const selectedDirection = directionModel.directions.find(
    direction => direction.id === selectedDirectionId
  );

  const openPractice = () => {
    setActiveGrowthModel(withPractice(growthModel, practiceModel));
    setPage('practice');
  };
  const openGrowth = () => {
    setActiveGrowthModel(growthModel);
    setPage('growth');
  };
  const revealReference = (
    /** 是否同时请求 AI 复盘；联动 Story 只保留交互意图。 */ _input: {
      generateAiReview: boolean;
    }
  ) => {
    setActiveGrowthModel(current => ({
      ...current,
      practice: {
        ...current.practice,
        referenceVisibility: 'revealed',
      },
    }));
    setPage('growth');
  };
  const selectAttempt = (/** 要展示的历次回答标识。 */ attemptId: string) =>
    setActiveGrowthModel(current => ({
      ...current,
      practice: {
        ...current.practice,
        attemptHistory: {
          ...current.practice.attemptHistory,
          selectedAttemptId: attemptId,
        },
      },
    }));

  const adjustmentContent = (() => {
    if (adjustmentModel.status === 'applied') {
      return (
        <PlanAdjustmentSummary
          model={adjustmentModel}
          onBackToPlan={() => setPage('overview')}
        />
      );
    }
    if (adjustmentModel.status === 'approval_required') {
      return (
        <PlanChangeApproval
          model={adjustmentModel}
          onApprove={() => undefined}
          onBackToPlan={() => setPage('overview')}
          onReject={() => undefined}
        />
      );
    }
    return (
      <PlanAdjustmentRecovery
        model={{
          ...adjustmentModel,
          status: adjustmentModel.status as PlanAdjustmentRecoveryStatus,
        }}
        onBackToPlan={() => setPage('overview')}
        onRestore={() => undefined}
        onRetry={() => undefined}
      />
    );
  })();

  return (
    <div
      className="min-h-screen bg-[var(--ui-surface-base)] text-[var(--ui-text-primary)]"
      data-review-plan-journey
    >
      <header className="sticky top-0 z-30 border-b border-[var(--ui-border)] bg-[var(--ui-surface-base)] px-4 py-2.5 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)] text-[var(--ui-status-info)]">
              <BookOpenCheck aria-hidden="true" className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[9px] uppercase tracking-[0.16em] text-[var(--ui-text-subtle)]">
                Review Journey
              </p>
              <p className="truncate text-xs font-medium text-[var(--ui-text-primary)]">
                {PAGE_LABEL[page]}
              </p>
            </div>
          </div>
          <nav
            aria-label="复习功能入口预览"
            className="flex items-center gap-1 rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] p-1"
          >
            <button
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[10px] transition-colors ${
                page === 'directions'
                  ? 'bg-[var(--ui-selected-surface)] text-[var(--ui-action)]'
                  : 'text-[var(--ui-text-secondary)] hover:text-[var(--ui-text-primary)]'
              }`}
              data-journey-entry="session_review"
              onClick={() => setPage('directions')}
              type="button"
            >
              <ClipboardCheck aria-hidden="true" className="h-3.5 w-3.5" />
              整轮复盘
            </button>
            <button
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[10px] transition-colors ${
                page === 'overview'
                  ? 'bg-[var(--ui-selected-surface)] text-[var(--ui-action)]'
                  : 'text-[var(--ui-text-secondary)] hover:text-[var(--ui-text-primary)]'
              }`}
              data-journey-entry="review_center"
              onClick={() => setPage('overview')}
              type="button"
            >
              <Home aria-hidden="true" className="h-3.5 w-3.5" />
              复习中心
            </button>
          </nav>
        </div>
      </header>

      <div className="mx-auto max-w-[1500px] px-4 py-4">
        {page !== 'directions' && page !== 'overview' ? (
          <button
            className="mb-3 inline-flex items-center gap-1.5 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2.5 py-1.5 text-[10px] text-[var(--ui-text-secondary)] transition-colors hover:text-[var(--ui-text-primary)]"
            data-journey-back
            onClick={() => setPage('overview')}
            type="button"
          >
            <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
            返回复习计划
          </button>
        ) : null}

        <section
          data-journey-page={page}
          data-testid="review-plan-journey-page"
        >
          {page === 'directions' ? (
            <div className="mx-auto max-w-6xl">
              <ReviewDirectionSection
                model={directionModel}
                onRegenerate={() => undefined}
                onRequestCardPoolDirections={() => undefined}
                onSelectDirection={setSelectedDirectionId}
              />
              {selectedDirection ? (
                <PlanDestinationDialog
                  direction={selectedDirection}
                  existingPlans={directionModel.existingPlans}
                  isOpen
                  onClose={() => setSelectedDirectionId(undefined)}
                  onConfirm={() => {
                    setSelectedDirectionId(undefined);
                    setPage('overview');
                  }}
                />
              ) : null}
            </div>
          ) : null}

          {page === 'overview' ? (
            <ReviewPlanOverview
              model={overviewModel}
              viewState={buildReviewPlanOverviewViewState({
                model: overviewModel,
              })}
              onCreatePlan={() => setPage('directions')}
              onOpenAdjustment={() => setPage('adjustment')}
              onOpenCard={openGrowth}
              onPausePlan={() => undefined}
              onRegeneratePlan={() => undefined}
              onResumePlan={() => undefined}
              onRetryEvaluation={() => undefined}
              onSelectPlan={() => undefined}
              onStartReview={openPractice}
            />
          ) : null}

          {page === 'practice' || page === 'growth' ? (
            <CardGrowthDetail
              model={activeGrowthModel}
              onAnswerChange={() => undefined}
              onAudioAction={() => undefined}
              onPausePractice={() => setPage('overview')}
              onRetryAttemptReview={() => undefined}
              onRetrySpeechAvailability={() => undefined}
              onRevealReference={revealReference}
              onSelectAttempt={selectAttempt}
              onSelectDevice={() => undefined}
              onSelectRating={() => undefined}
              onSetGenerateAiReview={() => undefined}
              onSubmitAndAdvance={() => undefined}
              onSubmitBufferedAudio={() => undefined}
              onToggleCapture={() => undefined}
            />
          ) : null}

          {page === 'adjustment' ? (
            <div className="mx-auto max-w-5xl">{adjustmentContent}</div>
          ) : null}
        </section>
      </div>
    </div>
  );
};
