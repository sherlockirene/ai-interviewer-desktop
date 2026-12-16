// 面试官整轮评分之后的可执行考察计划。
import { useTranslation } from 'react-i18next';
import type { InterviewerSessionReviewReadyContract } from 'renderer/application/domain/replay/interviewerReview/interviewerSessionReviewV2';

/** 下一轮计划组件参数。 */
export interface InterviewerSessionNextRoundPlanProps {
  /** 已按优先级排序的下一轮计划。 */ items: InterviewerSessionReviewReadyContract['nextRoundPlan'];
}

/** 展示问题与正反判据，支持面试官直接执行。 */
export const InterviewerSessionNextRoundPlan = ({
  items,
}: InterviewerSessionNextRoundPlanProps) => {
  const { t } = useTranslation('interview');
  return (
    <section className="min-w-0 space-y-2">
      <header>
        <h4 className="text-sm font-semibold text-[var(--ui-text-primary)]">
          {t('interviewerSessionReview.nextRoundTitle')}
        </h4>
        <p className="mt-0.5 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-subtle)]">
          {t('interviewerSessionReview.nextRoundDescription')}
        </p>
      </header>
      <div
        className="grid gap-3 lg:grid-cols-3"
        data-interviewer-session-next-round
      >
        {items.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[var(--ui-border)] bg-[var(--ui-surface-base)] px-4 py-8 text-center text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)] lg:col-span-3">
            {t('interviewerSessionReview.missingAiSection')}
          </div>
        ) : (
          items.map(item => (
            <article
              className="min-w-0 rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] p-3"
              data-interviewer-next-round-item
              key={item.id}
            >
              <div className="flex items-start justify-between gap-2">
                <h5 className="text-xs font-medium leading-5 text-[var(--ui-text-primary)]">
                  {item.objective}
                </h5>
                <span className="shrink-0 rounded-full border border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)] px-2 py-0.5 text-[length:var(--ui-font-size-9px)] text-[var(--ui-status-info)]">
                  {t('interviewerSessionReview.priority', {
                    count: item.priority,
                  })}
                </span>
              </div>
              <div className="mt-3 border-l-2 border-[var(--ui-status-info-border)] pl-2.5">
                <p className="text-[length:var(--ui-font-size-9px)] text-[var(--ui-status-info)]">
                  {t('interviewerSessionReview.suggestedQuestion')}
                </p>
                <p className="mt-1 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-primary)]">
                  {item.suggestedQuestion}
                </p>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <PlanField
                  label={t('interviewerSessionReview.positiveSignal')}
                  tone="positive"
                  value={item.positiveSignal}
                />
                <PlanField
                  label={t('interviewerSessionReview.riskSignal')}
                  tone="risk"
                  value={item.riskSignal}
                />
              </div>
            </article>
          ))
        )}
      </div>
    </section>
  );
};

/** 计划字段参数。 */
interface PlanFieldProps {
  /** 字段名称。 */ label: string /** 字段内容。 */;
  value: string /** 可选语义色。 */;
  tone?: 'positive' | 'risk';
}
const PlanField = ({ label, value, tone }: PlanFieldProps) => (
  <div className="min-w-0">
    <p
      className={
        tone === 'positive'
          ? 'text-[length:var(--ui-font-size-9px)] text-[var(--ui-status-success)]'
          : tone === 'risk'
            ? 'text-[length:var(--ui-font-size-9px)] text-[var(--ui-status-error)]'
            : 'text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]'
      }
    >
      {label}
    </p>
    <p className="mt-1 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-primary)]">
      {value}
    </p>
  </div>
);
