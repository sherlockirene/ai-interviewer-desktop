// 复习计划总览的训练路径与当前关卡门槛。
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import { Check, Flag, LockKeyhole, Target } from 'lucide-react';
import type { ReviewPlanStageDisplayModel } from '../../model/reviewPlanDisplayModels';
import {
  REVIEW_PLAN_SECTION_SURFACE,
  REVIEW_PLAN_SECTION_TITLE,
  REVIEW_PLAN_SUPPORT_SURFACE,
} from '../reviewPlanVisualStyles';
import { ReviewPlanProgressRing } from './ReviewPlanProgressRing';
import { ReviewPlanStageCriterionCard } from './ReviewPlanStageCriterionCard';

/** 复习计划阶段参数。 */
export interface ReviewPlanStagesProps {
  /** 按计划顺序排列的阶段。 */
  stages: ReviewPlanStageDisplayModel[];
}

const TEXT = createI18nTextProxy('reviewPlan', 'ui.stages', {
  active: '进行中',
  completed: '已完成',
  completionPolicyFallback: '当前阶段条件全部达成',
  criteria: '晋级条件',
  currentDetail: '当前阶段拆解',
  description: '基线摸底 → 重点强化 → 模拟考试；考试通过后完成计划。',
  empty: '创建计划后，训练路径会显示在这里。',
  examResultDetails: '查看考试结果',
  failedCards: '未通过卡片',
  nextGate: '下一关门槛',
  pending: '已锁定',
  pendingCriterion: '尚未达成',
  source: 'AI 规划 · 规则推进',
  title: '训练路径',
});

const formatCriterionProgress = (label: string): string =>
  translateI18nText(
    'reviewPlan',
    'ui.stages.criterionProgress',
    '{{label}} progress',
    { label }
  );

const formatPlannedWindow = (
  plannedWindowLabel: string,
  timingStatusLabel?: string
): string =>
  translateI18nText(
    'reviewPlan',
    'ui.stages.plannedWindow',
    'Suggested {{window}} · {{status}}',
    { window: plannedWindowLabel, status: timingStatusLabel ?? '' }
  );

/** 展示 AI 规划但由确定性规则推进的训练路径。 */
export const ReviewPlanStages = ({
  /** 已排序且完成进度计算的阶段。 */
  stages,
}: ReviewPlanStagesProps) => {
  const activeStage = stages.find(stage => stage.status === 'active');
  const nextStage = activeStage
    ? stages.find(stage => stage.order === activeStage.order + 1)
    : undefined;

  return (
    <section
      className={REVIEW_PLAN_SECTION_SURFACE}
      data-overview-section="stages"
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3
            className={`flex items-center gap-2 ${REVIEW_PLAN_SECTION_TITLE}`}
          >
            <Flag
              aria-hidden="true"
              className="h-4 w-4 text-[var(--ui-status-info)]"
            />
            {TEXT.title}
          </h3>
          <p className="mt-1 text-[length:var(--ui-font-size-11px)] leading-4 text-[var(--ui-text-subtle)]">
            {TEXT.description}
          </p>
        </div>
        <span className="rounded border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2 py-1 text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
          {TEXT.source}
        </span>
      </header>

      <div
        className="mt-3 grid gap-2 lg:grid-cols-3"
        data-review-plan-stage-grid
      >
        {stages.length === 0 ? (
          <div
            className={`col-span-full ${REVIEW_PLAN_SUPPORT_SURFACE} px-4 py-8 text-center text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]`}
          >
            {TEXT.empty}
          </div>
        ) : null}
        {stages.map(stage => (
          <article
            className={`relative min-w-0 rounded-lg p-3 ${
              stage.status === 'active'
                ? 'bg-[var(--ui-selected-surface)] ring-1 ring-inset ring-[var(--ui-selected-border)]'
                : 'bg-[var(--ui-surface-raised)]'
            }`}
            data-review-plan-stage={stage.id}
            key={stage.id}
          >
            <div className="flex min-w-0 items-center gap-3">
              <ReviewPlanProgressRing
                ariaLabel={`${stage.title}，${stage.progressLabel}`}
                dataAttribute="data-review-plan-stage-progress-chart"
                size={84}
                tone={stage.status}
                value={stage.progressPercent}
              />
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1.5 text-[length:var(--ui-font-size-9px)] font-medium text-[var(--ui-text-secondary)]">
                  {stage.status === 'completed' ? (
                    <Check
                      aria-hidden="true"
                      className="h-3 w-3 text-[var(--ui-status-success)]"
                    />
                  ) : stage.status === 'pending' ? (
                    <LockKeyhole
                      aria-hidden="true"
                      className="h-3 w-3 text-[var(--ui-text-subtle)]"
                    />
                  ) : (
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--ui-action)]" />
                  )}
                  {`${stage.order}. ${TEXT[stage.status]}`}
                </span>
                <h4 className="mt-1 text-[length:var(--ui-font-size-12px)] font-semibold text-[var(--ui-text-primary)]">
                  {stage.title}
                </h4>
                {stage.progressLabel !== `${stage.progressPercent}%` ? (
                  <p className="mt-0.5 text-[length:var(--ui-font-size-9px)] leading-4 text-[var(--ui-text-subtle)]">
                    {stage.progressLabel}
                  </p>
                ) : null}
                <p className="mt-1.5 text-[length:var(--ui-font-size-9px)] leading-4 text-[var(--ui-text-secondary)]">
                  {stage.objective}
                </p>
                {stage.plannedWindowLabel ? (
                  <p className="mt-1 text-[length:var(--ui-font-size-8px)] leading-3.5 text-[var(--ui-status-info)]">
                    {formatPlannedWindow(
                      stage.plannedWindowLabel,
                      stage.timingStatusLabel
                    )}
                  </p>
                ) : null}
                {stage.recommendationSummary ? (
                  <p
                    className="mt-1 text-[length:var(--ui-font-size-8px)] leading-3.5 text-[var(--ui-status-success)]"
                    data-review-plan-stage-recommendation
                  >
                    {stage.recommendationSummary}
                  </p>
                ) : null}
              </div>
            </div>
            {stage.entryConditionLabel &&
            stage.status === 'pending' &&
            stage.id !== nextStage?.id ? (
              <p className="mt-2 flex items-start gap-1.5 text-[length:var(--ui-font-size-8px)] leading-3.5 text-[var(--ui-text-subtle)]">
                <LockKeyhole
                  aria-hidden="true"
                  className="mt-0.5 h-3 w-3 shrink-0"
                />
                <span>{stage.entryConditionLabel}</span>
              </p>
            ) : null}
          </article>
        ))}
      </div>

      {activeStage ? (
        <article className="mt-4 rounded-lg bg-[var(--ui-surface-raised)] p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-[length:var(--ui-font-size-10px)] font-semibold text-[var(--ui-text-primary)]">
                <Target
                  aria-hidden="true"
                  className="h-3.5 w-3.5 text-[var(--ui-status-info)]"
                />
                {TEXT.currentDetail}
              </p>
              <p className="mt-1.5 text-[length:var(--ui-font-size-11px)] font-semibold text-[var(--ui-text-primary)]">
                {activeStage.title}
              </p>
            </div>
            {nextStage ? (
              <div className="flex min-w-0 w-2/5 items-start gap-2 rounded-md bg-[var(--ui-surface-card)] px-3 py-2.5">
                <LockKeyhole
                  aria-hidden="true"
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ui-status-info)]"
                />
                <div className="min-w-0">
                  <p className="text-[length:var(--ui-font-size-9px)] font-medium text-[var(--ui-text-secondary)]">
                    {TEXT.nextGate}
                  </p>
                  <p className="mt-0.5 text-[length:var(--ui-font-size-9px)] leading-4 text-[var(--ui-text-subtle)]">
                    {nextStage.entryConditionLabel ??
                      activeStage.completionPolicyLabel ??
                      TEXT.completionPolicyFallback}
                  </p>
                </div>
              </div>
            ) : null}
          </div>

          {activeStage.lastExamResultNotice ? (
            <div
              className="mt-3 rounded border border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] px-3 py-2"
              data-review-plan-exam-result
            >
              <div
                className="inline-block max-w-full align-top"
                data-review-plan-exam-result-copy
              >
                <p className="text-[length:var(--ui-font-size-9px)] font-medium text-[var(--ui-status-warning)]">
                  {activeStage.lastExamResultNotice.title}
                </p>
                <p className="mt-1 text-[length:var(--ui-font-size-9px)] leading-4 text-[var(--ui-status-warning)]">
                  {activeStage.lastExamResultNotice.detail}
                </p>
                <details
                  className="mt-2 border-t border-[var(--ui-status-warning-border)] pt-2"
                  data-review-plan-exam-result-details
                >
                  <summary className="cursor-pointer text-[length:var(--ui-font-size-9px)] text-[var(--ui-status-warning)]">
                    {TEXT.examResultDetails}
                  </summary>
                  <div className="mt-2">
                    <p className="text-[length:var(--ui-font-size-8px)] font-medium text-[var(--ui-status-warning)]">
                      {TEXT.failedCards}
                    </p>
                    <ul className="mt-1 space-y-1 text-[length:var(--ui-font-size-8px)] leading-3.5 text-[var(--ui-status-warning)]">
                      {activeStage.lastExamResultNotice.failedCards.map(
                        card => (
                          <li key={card.cardId}>{card.title}</li>
                        )
                      )}
                    </ul>
                  </div>
                </details>
              </div>
            </div>
          ) : null}

          {activeStage.detailStatus &&
          activeStage.detailStatus !== 'ready' &&
          activeStage.detailMessage ? (
            <p className="mt-3 rounded border border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] px-3 py-2 text-[length:var(--ui-font-size-9px)] leading-4 text-[var(--ui-status-warning)]">
              {activeStage.detailMessage}
            </p>
          ) : null}

          {activeStage.criteria?.length ? (
            <div className="mt-3" data-review-plan-stage-criteria>
              <p className="text-[length:var(--ui-font-size-9px)] font-medium text-[var(--ui-text-secondary)]">
                {TEXT.criteria}
              </p>
              <div className="mt-2 grid gap-2 lg:grid-cols-3">
                {activeStage.criteria.map(criterion => (
                  <ReviewPlanStageCriterionCard
                    completedLabel={TEXT.completed}
                    criterion={criterion}
                    pendingLabel={TEXT.pendingCriterion}
                    progressAriaLabel={formatCriterionProgress(criterion.label)}
                    key={criterion.id}
                  />
                ))}
              </div>
            </div>
          ) : null}
        </article>
      ) : null}
    </section>
  );
};
