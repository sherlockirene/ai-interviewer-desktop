import type { InterviewContextUsage } from 'lib/ai/taskSpecs/interviewContextUsage';
import { useTranslation } from 'react-i18next';
import { ContextDetailPopover } from './ContextDetailPopover';

/** 中文：紧凑展示本题实际选择的上下文及文本输入估算。 */
export function ContextUsageIndicator({
  usage,
}: { usage: InterviewContextUsage }) {
  const { t } = useTranslation('interview');
  const entries = [
    {
      label: t('contextUsage.system'),
      value: usage.estimatedTokens.system,
      color: 'var(--ui-text-subtle)',
    },
    {
      label: t('contextUsage.question'),
      value: usage.estimatedTokens.question,
      color: 'var(--chart-2)',
    },
    {
      label: t('contextUsage.interview'),
      value: usage.estimatedTokens.interview,
      color: 'var(--chart-1)',
    },
    {
      label: t('contextUsage.shortTitle'),
      value: usage.estimatedTokens.shortTerm,
      color: 'var(--chart-3)',
    },
    {
      label: t('contextUsage.knowledgeTitle'),
      value: usage.estimatedTokens.knowledge,
      color: 'var(--chart-4)',
    },
  ];
  const total = entries.reduce((sum, item) => sum + Math.max(0, item.value), 0);
  const exactPercentages = entries.map(item =>
    total ? (Math.max(0, item.value) / total) * 100 : 0
  );
  const tooltipPercentages = exactPercentages.map(Math.floor);
  const remainders = exactPercentages
    .map((value, index) => ({ index, remainder: value - Math.floor(value) }))
    .sort(
      (left, right) =>
        right.remainder - left.remainder || left.index - right.index
    );
  let remainingPercentage = total
    ? 100 - tooltipPercentages.reduce((sum, value) => sum + value, 0)
    : 0;
  for (const item of remainders) {
    if (remainingPercentage <= 0) break;
    tooltipPercentages[item.index] += 1;
    remainingPercentage -= 1;
  }
  let position = 0;
  const gradient = entries
    .map(item => {
      const start = position;
      position += total ? (Math.max(0, item.value) / total) * 100 : 0;
      return `${item.color} ${start}% ${position}%`;
    })
    .join(', ');
  return (
    <span
      className="inline-flex flex-wrap items-center gap-2 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-secondary)]"
      data-testid="context-usage"
    >
      <span>
        {usage.interviewContext
          ? t('contextUsage.interview')
          : t('contextUsage.noInterview')}
      </span>
      <span aria-hidden="true">·</span>
      <ContextDetailPopover
        kind="shortTerm"
        usage={usage}
        label={t('contextUsage.short', { count: usage.shortTermTurns })}
      />
      <span aria-hidden="true">·</span>
      <ContextDetailPopover
        kind="knowledge"
        usage={usage}
        label={usage.knowledgeStatus && usage.knowledgeStatus !== 'used'
          ? t(`contextUsage.knowledgeStatus.${usage.knowledgeStatus}`)
          : t('contextUsage.knowledge', { count: usage.knowledgeChunks })}
      />
      <span
        className="relative group inline-flex"
        role="img"
        aria-label={t('contextUsage.inputEstimate')}
      >
        <span
          className="h-3 w-3 rounded-full"
          style={{ background: `conic-gradient(${gradient})` }}
          aria-hidden="true"
        >
          <span className="block h-1.5 w-1.5 rounded-full bg-[var(--ui-surface-raised)] translate-x-[3px] translate-y-[3px]" />
        </span>
        <span
          role="tooltip"
          className="pointer-events-none invisible absolute bottom-full right-0 z-50 mb-2 w-40 rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] p-2 text-xs shadow-lg group-hover:visible"
        >
          <span className="mb-1 block">{t('contextUsage.inputEstimate')}</span>
          {entries.map((item, index) => (
            <span key={item.label} className="flex justify-between gap-4">
              <span>{item.label}</span>
              <span>{tooltipPercentages[index]}%</span>
            </span>
          ))}
        </span>
      </span>
    </span>
  );
}
