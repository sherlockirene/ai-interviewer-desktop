// 中文：实验标题在同一信息行内安放完整度，问题与优先级按基线对齐。
import { RotateCcw, UserRound } from 'lucide-react';
import type { CSSProperties } from 'react';

interface SingleCardReviewReadingFlowHeaderProps {
  /** 当前题目与题号。 */
  question: string;
  /** 来自当前复盘数据的优先级文字。 */
  priorityLabel: string;
  /** 由生产评分元数据确定的字段覆盖百分比。 */
  completenessPercent: number;
  /** 完整度的悬停和无障碍说明。 */
  completenessDescription: string;
}

const TEXT = {
  perspective: '面试者视角',
  scope: '单题复盘',
  regenerate: '重新生成复盘',
};

/** 中文：仅渲染实验页标题，不触发真实生成任务。 */
export const SingleCardReviewReadingFlowHeader = ({
  question,
  priorityLabel,
  completenessPercent,
  completenessDescription,
}: SingleCardReviewReadingFlowHeaderProps) => (
  <header
    className="single-card-review-reading-flow__header"
    data-review-section-header
  >
    <div className="single-card-review-reading-flow__toolbar">
      <div
        className="single-card-review-reading-flow__identity"
        data-review-section-identity
      >
        <UserRound aria-hidden="true" size={15} />
        <span>{TEXT.perspective}</span>
        <span aria-hidden="true">·</span>
        <span>{TEXT.scope}</span>
        <button
          aria-describedby="single-card-review-completeness-tooltip"
          aria-label={`复盘字段完整度 ${completenessPercent}%`}
          className="single-card-review-reading-flow__completeness"
          data-completeness={completenessPercent}
          data-reading-flow-completeness-indicator
          style={
            {
              '--reading-flow-completeness': `${completenessPercent}%`,
            } as CSSProperties
          }
          title={completenessDescription}
          type="button"
        >
          <span
            aria-hidden="true"
            className="single-card-review-reading-flow__completeness-ring"
          />
          <span aria-hidden="true">{completenessPercent}%</span>
          <span
            className="single-card-review-reading-flow__sr-only"
            id="single-card-review-completeness-tooltip"
          >
            {completenessDescription}
          </span>
        </button>
      </div>
      <button
        className="single-card-review-reading-flow__regenerate"
        type="button"
      >
        <RotateCcw aria-hidden="true" size={14} />
        {TEXT.regenerate}
      </button>
    </div>
    <div className="single-card-review-reading-flow__question-row">
      <span className="single-card-review-reading-flow__priority">
        {priorityLabel}
      </span>
      <h2 data-review-question>{question}</h2>
    </div>
  </header>
);
