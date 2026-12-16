// 单卡复盘与评分共用的五维证据和行动信息展示组件。
import React from 'react';

/** 单个评分维度的展示证据。 */
export interface DimensionEvidenceItem {
  /** 固定维度标识，用于保持本地选择状态。 */
  id: string;
  /** 向用户展示的本地化维度名称。 */
  label: string;
  /** 0–100 的维度分数。 */
  score: number;
  /** 支撑当前分数的简短、可核对证据。 */
  evidence: string;
}

/** SingleCardInsightDetails 的展示参数。 */
export interface SingleCardInsightDetailsProps {
  /** 固定顺序的完整维度证据；通常为五维。 */
  dimensionEvidence: DimensionEvidenceItem[];
}

/** 在固定高度内展示五维比较与当前选中证据。 */
export const SingleCardInsightDetails = ({
  dimensionEvidence,
}: SingleCardInsightDetailsProps) => {
  const [activeId, setActiveId] = React.useState(dimensionEvidence[0]?.id);
  const active =
    dimensionEvidence.find(item => item.id === activeId) ??
    dimensionEvidence[0];

  if (!active) return null;

  return (
    <div className="min-w-0 space-y-2.5" data-single-card-insight-details>
      {active ? (
        <div className="min-w-0 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] p-2.5">
          <div className="grid grid-cols-5 gap-1" role="tablist">
            {dimensionEvidence.map(item => (
              <button
                aria-pressed={item.id === active.id}
                className={
                  item.id === active.id
                    ? 'min-w-0 rounded px-1.5 py-1.5 bg-[var(--ui-selected-surface)] text-[var(--ui-action)] ring-1 ring-[var(--ui-action)]'
                    : 'min-w-0 rounded px-1.5 py-1.5 text-[var(--ui-text-subtle)] hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)]'
                }
                data-dimension-evidence-trigger
                data-dimension-id={item.id}
                key={item.id}
                onClick={() => setActiveId(item.id)}
                role="tab"
                type="button"
              >
                <span className="block truncate text-[length:var(--ui-font-size-10px)]">{item.label}</span>
                <span className="block text-xs font-semibold tabular-nums">
                  {item.score}
                </span>
              </button>
            ))}
          </div>
          <p className="mt-2 select-text text-xs leading-5 text-[var(--ui-text-primary)]">
            {active.evidence}
          </p>
        </div>
      ) : null}
    </div>
  );
};
