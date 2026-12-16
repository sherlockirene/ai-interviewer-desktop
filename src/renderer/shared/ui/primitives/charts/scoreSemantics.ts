// 评分图表共享的固定档位与中央语义色映射。

/** 评分档位的稳定语义 ID。 */
export type ScoreTone = 'gap' | 'partial' | 'good' | 'strong';

/** 根据 0–100 分数返回稳定档位。 */
export const getScoreTone = (score: number): ScoreTone => {
  if (score >= 90) return 'strong';
  if (score >= 75) return 'good';
  if (score >= 60) return 'partial';
  return 'gap';
};

/** 图表与 HTML 图例共用评分角色，实际色值只在中央色表定义。 */
export const SCORE_TONE_COLORS: Record<ScoreTone, string> = {
  gap: 'var(--ui-status-error)',
  partial: 'var(--ui-status-warning)',
  good: 'var(--ui-status-info)',
  strong: 'var(--ui-status-success)',
};

/** 返回指定分数的 ECharts 颜色。 */
export const getScoreColor = (score: number): string =>
  SCORE_TONE_COLORS[getScoreTone(score)];

/** 总分和标签使用的低干扰语义色样式。 */
export const SCORE_TONE_CLASSES: Record<ScoreTone, string> = {
  gap: 'border-[var(--ui-status-error-border)] bg-[var(--ui-status-error-surface)] text-[var(--ui-status-error)]',
  partial:
    'border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] text-[var(--ui-status-warning)]',
  good: 'border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)] text-[var(--ui-status-info)]',
  strong:
    'border-[var(--ui-status-success-border)] bg-[var(--ui-status-success-surface)] text-[var(--ui-status-success)]',
};
