// 面试者单卡当前维度的完整改进工作台。
import { createI18nTextProxy } from 'i18n/proxyText';

/** 面试者维度详情。 */
export interface CandidateDimensionWorkspaceDetail {
  /** 当前维度中值得保留的表现。 */
  strength?: string;
  /** 当前维度最影响结果的缺口。 */
  gap?: string;
  /** 下一次回答可直接执行的动作。 */
  improvementAction?: string;
  /** 只针对当前维度的短改写示例。 */
  rewriteExample?: string;
}

/** CandidateDimensionWorkspace 的展示参数。 */
export interface CandidateDimensionWorkspaceProps {
  /** 当前维度的本地化名称。 */
  label: string;
  /** 当前维度的可核对评分证据。 */
  evidence?: string;
  /** 随维度整体切换的诊断详情。 */
  detail: CandidateDimensionWorkspaceDetail;
  /** 单题阅读布局以纵向正文呈现，global fallback 保持原紧凑样式。 */
  variant?: 'default' | 'reading';
}

const LABELS = createI18nTextProxy(
  'interview',
  'reviewInsights.candidateDimension',
  {
    action: '优先改进',
    evidence: '评分证据',
    gap: '关键缺口',
    rewrite: '维度短改写',
    strength: '值得保留',
  }
);

/** 展示证据、判断、行动和短改写闭环。 */
export const CandidateDimensionWorkspace = ({
  label,
  evidence,
  detail,
  variant = 'default',
}: CandidateDimensionWorkspaceProps) => (
  <section
    aria-label={label}
    className={
      variant === 'reading'
        ? 'candidate-review-diagnosis-copy'
        : 'rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] p-3'
    }
    data-candidate-dimension-workspace
    data-candidate-dimension-workspace-variant={variant}
  >
    {variant === 'reading' ? (
      <h4 className="sr-only">{label}</h4>
    ) : (
      <h4 className="text-sm font-medium text-[var(--ui-text-primary)]">
        {label}
      </h4>
    )}
    <div
      className={
        variant === 'reading'
          ? 'candidate-review-diagnosis-copy__entries'
          : 'mt-2 grid gap-2 md:grid-cols-2'
      }
    >
      {[
        [LABELS.evidence, evidence],
        [LABELS.strength, detail.strength],
        [LABELS.gap, detail.gap],
        [LABELS.action, detail.improvementAction],
      ]
        .flatMap(([title, value]) => (value ? [[title, value] as const] : []))
        .map(([title, value]) => (
          <div
            className={
              variant === 'reading'
                ? 'candidate-review-diagnosis-copy__entry'
                : 'min-w-0 rounded border border-[var(--ui-border)] p-2'
            }
            data-candidate-diagnosis-entry={String(title)}
            key={title}
          >
            <p className="candidate-review-diagnosis-copy__label text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-subtle)]">
              {title}
            </p>
            <p className="candidate-review-diagnosis-copy__body mt-1 select-text text-xs leading-5 text-[var(--ui-text-primary)]">
              {value}
            </p>
          </div>
        ))}
    </div>
    {detail.rewriteExample ? (
      <div className="mt-2 rounded border border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)] p-2">
        <p className="text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-status-info)]">
          {LABELS.rewrite}
        </p>
        <p className="mt-1 select-text text-xs leading-5 text-[var(--ui-text-primary)]">
          {detail.rewriteExample}
        </p>
      </div>
    ) : null}
  </section>
);
