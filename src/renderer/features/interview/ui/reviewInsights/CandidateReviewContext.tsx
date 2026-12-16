// 面试者单卡复盘的题目理解和复习焦点摘要。
import { createI18nTextProxy } from 'i18n/proxyText';

/** 模型对当前题目的理解与复习建议。 */
export interface CandidateReviewContextProps {
  /** 模型归纳的题目考察意图。 */
  intent?: string;
  /** 模型归纳的最多四项期望能力。 */
  expectedCapabilities?: string[];
  /** 模型建议的后续复习重点。 */
  reviewFocus?: string;
  /** 模型建议的复习优先级。 */
  priority?: CandidateReviewPriority;
}

/** 模型给出的复习优先级。 */
export type CandidateReviewPriority = 'high' | 'medium' | 'low';

/** 三张摘要卡只接收各自显示的内容；优先级由问题标题区展示。 */
interface CandidateReviewContextViewProps
  extends Pick<
    CandidateReviewContextProps,
    'intent' | 'expectedCapabilities' | 'reviewFocus'
  > {
  summary?: string;
}

const CONTEXT_TEXT = createI18nTextProxy(
  'interview',
  'reviewInsights.singleCard.context',
  {
    capabilities: '期望能力',
    focus: '复习焦点',
    intent: '题目理解',
    summary: '复盘结论',
  }
);

/** 以三张并列摘要卡呈现结论、题意和复习焦点。 */
export const CandidateReviewContext = ({
  summary,
  intent,
  expectedCapabilities = [],
  reviewFocus,
}: CandidateReviewContextViewProps) => {
  if (
    !summary &&
    !intent &&
    expectedCapabilities.length === 0 &&
    !reviewFocus
  ) {
    return null;
  }
  const summaryCount =
    Number(Boolean(summary)) +
    Number(Boolean(intent || expectedCapabilities.length > 0)) +
    Number(Boolean(reviewFocus));
  return (
    <section
      className="candidate-review-summary-grid"
      data-candidate-review-context
      data-candidate-review-summary-count={summaryCount}
      data-candidate-review-summary-group
    >
      {summary ? (
        <article
          className="candidate-review-summary-card"
          data-candidate-summary-card="summary"
        >
          <h4>{CONTEXT_TEXT.summary}</h4>
          <p data-review-narrative-summary>{summary}</p>
        </article>
      ) : null}
      {intent || expectedCapabilities.length > 0 ? (
        <article
          className="candidate-review-summary-card"
          data-candidate-summary-card="intent"
        >
          <h4>{CONTEXT_TEXT.intent}</h4>
          {intent ? <p>{intent}</p> : null}
          {expectedCapabilities.length > 0 ? (
            <div className="candidate-review-summary-capabilities">
              <span>{CONTEXT_TEXT.capabilities}</span>
              <div>
                {expectedCapabilities.map(item => (
                  <span key={item}>{item}</span>
                ))}
              </div>
            </div>
          ) : null}
        </article>
      ) : null}
      {reviewFocus ? (
        <article
          className="candidate-review-summary-card"
          data-candidate-summary-card="focus"
        >
          <h4>{CONTEXT_TEXT.focus}</h4>
          <p>{reviewFocus}</p>
        </article>
      ) : null}
    </section>
  );
};
