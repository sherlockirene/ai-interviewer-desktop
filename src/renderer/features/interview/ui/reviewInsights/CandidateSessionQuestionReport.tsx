import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
// 整轮复盘的逐题总分、维度热力与题目详情区块。
import React from 'react';
import { useTranslation } from 'react-i18next';
import type { CandidateSessionReviewReadyContract } from 'renderer/application/domain/replay/review/candidateSessionReviewV2';
import { REVIEW_DIMENSION_DEFINITIONS } from 'renderer/application/domain/replay/scoring';
import { DimensionHeatmap } from 'renderer/shared/ui/primitives/charts';
import {
  CANDIDATE_SESSION_DIMENSION_LABELS,
  CandidateSessionChartPanel,
} from './CandidateSessionReviewPresentation';

const TEXT = createI18nTextProxy(
  'interview',
  'reviewInsights.sessionReport.question',
  {
    totalDescription:
      '总分由同一套五维固定权重确定性计算；点击分值条切换题目。',
    totalTitle: '逐题总分',
    totalAria: '整轮逐题总分',
    heatmapDescription:
      '横向比较同一道题的五个维度，纵向比较同一维度在不同题目的表现；颜色越亮代表分数越高。',
    heatmapTitle: '题目 × 维度',
    heatmapAria: '整轮题目与维度热力图',
    selectAria: '选择题目',
    questionLabel: '第 {{order}} 题',
    currentQuestion: '当前题目',
    questionHeader: '第 {{order}} 题 · {{title}}',
  }
);

/** CandidateSessionQuestionReport 的展示与联动参数。 */
export interface CandidateSessionQuestionReportProps {
  /** 已完成聚合与 AI 叙事映射的整轮复盘生产数据。 */
  review: CandidateSessionReviewReadyContract;
  /** 当前联动选中的题目 ID。 */
  activeCardId: string;
  /** 用户选择题目后更新入口层状态。 */
  onCardSelect: (/** 稳定题目 ID。 */ cardId: string) => void;
}

/** 用图表比较逐题表现，并展示当前题目的可执行复盘信息。 */
export const CandidateSessionQuestionReport = ({
  review,
  activeCardId,
  onCardSelect,
}: CandidateSessionQuestionReportProps) => {
  const tabsRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const selected = Array.from(
      tabsRef.current?.querySelectorAll<HTMLElement>(
        '[data-session-card-select]'
      ) ?? []
    ).find(element => element.dataset.sessionCardSelect === activeCardId);
    const host = tabsRef.current;
    if (
      selected &&
      host &&
      (selected.offsetLeft < host.scrollLeft ||
        selected.offsetLeft + selected.offsetWidth >
          host.scrollLeft + host.clientWidth)
    ) {
      host.scrollTo?.({
        left:
          selected.offsetLeft - host.clientWidth / 2 + selected.offsetWidth / 2,
        behavior: 'smooth',
      });
    }
  }, [activeCardId]);
  const { t } = useTranslation('interview');
  const { cards, statistics } = review.report;
  const includedCards = cards.filter(card => card.included && card.dimensions);
  const activeCard =
    cards.find(card => card.cardId === activeCardId) ?? includedCards[0];
  return (
    <section className="space-y-3" data-session-question-report>
      <div>
        <h4 className="text-sm font-medium text-[var(--ui-text-primary)]">
          {t('sessionReview.questionReport')}
        </h4>
        <p className="mt-0.5 text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-subtle)]">
          {t('sessionReview.questionReportDescription')}
        </p>
      </div>
      <div className="grid min-w-0 gap-3 xl:grid-cols-2">
        <CandidateSessionChartPanel
          description={TEXT.heatmapDescription}
          title={TEXT.heatmapTitle}
        >
          <DimensionHeatmap
            ariaLabel={TEXT.heatmapAria}
            columns={REVIEW_DIMENSION_DEFINITIONS.map(item => ({
              id: item.id,
              label: CANDIDATE_SESSION_DIMENSION_LABELS[item.id],
            }))}
            height={Math.max(218, includedCards.length * 24 + 26)}
            activeRowId={activeCard?.cardId}
            onSelectRow={onCardSelect}
            rows={includedCards.map(card => ({
              id: card.cardId,
              label: translateI18nText(
                'interview',
                'reviewInsights.sessionReport.question.questionLabel',
                '第 {{order}} 题',
                { order: card.order }
              ),
            }))}
            cells={includedCards.flatMap(card =>
              REVIEW_DIMENSION_DEFINITIONS.map(item => ({
                rowId: card.cardId,
                columnId: item.id,
                value: card.dimensions?.[item.id] ?? 0,
              }))
            )}
          />
        </CandidateSessionChartPanel>
      </div>
      <div
        className="flex gap-1.5 overflow-x-auto pb-1"
        aria-label={TEXT.selectAria}
        ref={tabsRef}
      >
        {includedCards.map(card => (
          <button
            aria-pressed={card.cardId === activeCard?.cardId}
            className={[
              'shrink-0 rounded-md border px-2 py-1 text-[length:var(--ui-font-size-10px)] transition-colors',
              card.cardId === activeCard?.cardId
                ? 'border-[var(--ui-selected-border)] bg-[var(--ui-selected-surface)] text-[var(--ui-action)]'
                : 'border-[var(--ui-border)] bg-[var(--ui-surface-raised)] text-[var(--ui-text-secondary)] hover:bg-[var(--ui-neutral-hover)]',
            ].join(' ')}
            data-session-card-select={card.cardId}
            key={card.cardId}
            onClick={() => onCardSelect(card.cardId)}
            type="button"
          >
            {translateI18nText(
              'interview',
              'reviewInsights.sessionReport.question.questionHeader',
              '第 {{order}} 题 · {{title}}',
              { order: card.order, title: card.questionTitle }
            )}
          </button>
        ))}
      </div>
      {activeCard ? (
        <article className="grid gap-3 rounded-lg border border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)] p-3 md:grid-cols-3">
          <div>
            <p className="text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
              {TEXT.currentQuestion}
            </p>
            <h5 className="mt-1 text-xs font-medium text-[var(--ui-text-primary)]">
              {translateI18nText(
                'interview',
                'reviewInsights.sessionReport.question.questionHeader',
                '第 {{order}} 题 · {{title}}',
                { order: activeCard.order, title: activeCard.questionTitle }
              )}
            </h5>
            <p className="mt-1 text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-text-secondary)]">
              {activeCard.summary}
            </p>
          </div>
          <div>
            <p className="text-[length:var(--ui-font-size-10px)] text-[var(--ui-status-success)]">
              {t('sessionReview.keep')}
            </p>
            <p className="mt-1 text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-text-primary)]">
              {activeCard.strength}
            </p>
          </div>
          <div>
            <p className="text-[length:var(--ui-font-size-10px)] text-[var(--ui-status-warning)]">
              {t('sessionReview.gapAndFocus')}
            </p>
            <p className="mt-1 text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-text-primary)]">
              {activeCard.gap}
            </p>
            <p className="mt-1 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-subtle)]">
              {activeCard.reviewFocus}
            </p>
          </div>
        </article>
      ) : null}
    </section>
  );
};
