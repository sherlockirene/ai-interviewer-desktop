// 复盘与评分报告的数据来源边界图例。
import { createI18nTextProxy } from 'i18n/proxyText';

/** 报告来源图例的展示范围。 */
export interface ReviewDataProvenanceProps {
  /** 单卡只区分 AI 与本地派生，整轮额外说明跨题聚合。 */
  scope: 'card' | 'session';
}

const PROVENANCE_TEXT = createI18nTextProxy(
  'interview',
  'reviewInsights.provenance',
  {
    aiCard: 'AI 评价：维度分、证据与诊断',
    aiSession: 'AI 解读：跨题结论与行动建议',
    aggregate: '跨题聚合：均值、趋势与覆盖率',
    localCard: '本地计算：总分、档位、贡献与完整度',
    localSession: '本地计算：总分、分布与质量检查',
  }
);

/** 紧凑说明哪些内容来自模型、确定性计算或跨题聚合。 */
export const ReviewDataProvenance = ({ scope }: ReviewDataProvenanceProps) => (
  <aside
    className="flex select-text flex-wrap gap-x-3 gap-y-1 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2.5 py-1.5 text-[length:var(--ui-font-size-9px)] leading-4 text-[var(--ui-text-subtle)]"
    data-review-provenance
  >
    <span>
      {scope === 'card' ? PROVENANCE_TEXT.aiCard : PROVENANCE_TEXT.aiSession}
    </span>
    <span>
      {scope === 'card'
        ? PROVENANCE_TEXT.localCard
        : PROVENANCE_TEXT.localSession}
    </span>
    {scope === 'session' ? <span>{PROVENANCE_TEXT.aggregate}</span> : null}
  </aside>
);
