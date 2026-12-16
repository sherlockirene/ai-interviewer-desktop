// 整轮复盘的优先复习卡与分阶段复习计划区块。
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import { useTranslation } from 'react-i18next';
import type { CandidateSessionReviewReadyContract } from 'renderer/application/domain/replay/review/candidateSessionReviewV2';

const TEXT = createI18nTextProxy(
  'interview',
  'reviewInsights.sessionReport.studyPlan',
  {
    focus: '重点：{{value}}',
    completion: '完成标准：{{value}}',
  }
);

/** CandidateSessionStudyPlan 的展示参数。 */
export interface CandidateSessionStudyPlanProps {
  /** 已完成聚合与 AI 叙事映射的整轮复盘生产数据。 */
  review: CandidateSessionReviewReadyContract;
}

/** 展示本轮结束后可以直接执行的复习顺序与完成标准。 */
export const CandidateSessionStudyPlan = ({
  review,
}: CandidateSessionStudyPlanProps) => {
  const { t } = useTranslation('interview');
  const { cards } = review.report;

  return (
    <section className="space-y-3" data-session-study-plan>
      <div>
        <h4 className="text-sm font-medium text-[var(--ui-text-primary)]">
          {t('sessionReview.studyPlan')}
        </h4>
        <p className="mt-0.5 text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-subtle)]">
          {t('sessionReview.studyPlanDescription')}
        </p>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {review.studyPlan.priorityCards.map(item => {
          const card = cards.find(
            candidate => candidate.cardId === item.cardId
          );
          return (
            <article
              className="rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] p-3"
              data-session-priority-card
              key={item.cardId}
            >
              <div className="flex items-center justify-between gap-2">
                <h5 className="text-xs font-medium text-[var(--ui-text-primary)]">
                  {card?.questionTitle}
                </h5>
                <span className="text-[length:var(--ui-font-size-10px)] uppercase text-[var(--ui-status-warning)]">
                  {item.priority}
                </span>
              </div>
              <p className="mt-1.5 text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-text-secondary)]">
                {item.reason}
              </p>
              <p className="mt-1 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-subtle)]">
                {translateI18nText(
                  'interview',
                  'reviewInsights.sessionReport.studyPlan.focus',
                  TEXT.focus,
                  { value: item.reviewFocus }
                )}
              </p>
            </article>
          );
        })}
      </div>
      <ol className="grid gap-3 md:grid-cols-3">
        {review.studyPlan.phases.map(phase => (
          <li
            className="rounded-lg border border-[var(--ui-border)] bg-gradient-to-br from-[var(--ui-border)] to-transparent p-3"
            data-session-study-phase
            key={phase.order}
          >
            <div className="flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--ui-status-info-surface)] text-[length:var(--ui-font-size-10px)] text-[var(--ui-status-info)]">
                {phase.order}
              </span>
              <h5 className="text-xs font-medium text-[var(--ui-text-primary)]">
                {phase.title}
              </h5>
            </div>
            <p className="mt-2 text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-text-secondary)]">
              {phase.objective}
            </p>
            <ul className="mt-1.5 space-y-1">
              {phase.actions.map(action => (
                <li
                  className="text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-subtle)]"
                  key={action}
                >
                  • {action}
                </li>
              ))}
            </ul>
            <p className="mt-2 border-t border-[var(--ui-border)] pt-2 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-status-success)]">
              {translateI18nText(
                'interview',
                'reviewInsights.sessionReport.studyPlan.completion',
                TEXT.completion,
                { value: phase.successCriteria }
              )}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
};
