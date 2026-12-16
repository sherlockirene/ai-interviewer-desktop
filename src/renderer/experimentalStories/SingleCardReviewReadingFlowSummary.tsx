// 中文：将原复盘摘要字段排列为三张同级实验卡片。
import { createI18nTextProxy } from 'i18n/proxyText';
import type { CandidateReviewContextProps } from 'renderer/features/interview/ui/reviewInsights/CandidateReviewContext';

/** 中文：沿用原复盘字段，不产生新的分析结论。 */
interface SingleCardReviewReadingFlowSummaryProps
  extends CandidateReviewContextProps {
  summary: string;
}

const TEXT = { summary: '复盘结论' };
const CONTEXT_TEXT = createI18nTextProxy(
  'interview',
  'reviewInsights.singleCard.context',
  { intent: '题目理解', focus: '复习焦点', capabilities: '期望能力' }
);

/** 中文：只重组现有字段，期望能力归入题目理解，不生成额外结论。 */
export const SingleCardReviewReadingFlowSummary = ({
  summary,
  intent,
  reviewFocus,
  expectedCapabilities = [],
}: SingleCardReviewReadingFlowSummaryProps) => (
  <section className="reading-flow-summary-group" data-reading-summary-group>
    <article
      className="single-card-review-reading-flow__pane single-card-review-reading-flow__summary"
      data-reading-summary-card="summary"
    >
      <h3>{TEXT.summary}</h3>
      <p data-review-narrative-summary>{summary}</p>
    </article>
    <article
      className="single-card-review-reading-flow__pane"
      data-reading-summary-card="intent"
    >
      <h3>{CONTEXT_TEXT.intent}</h3>
      <p>{intent}</p>
      {expectedCapabilities.length > 0 ? (
        <div className="reading-flow-summary-group__capabilities">
          <span>{CONTEXT_TEXT.capabilities}</span>
          {expectedCapabilities.map(item => (
            <span key={item}>{item}</span>
          ))}
        </div>
      ) : null}
    </article>
    <article
      className="single-card-review-reading-flow__pane"
      data-reading-summary-card="focus"
    >
      <h3>{CONTEXT_TEXT.focus}</h3>
      <p>{reviewFocus}</p>
    </article>
  </section>
);
