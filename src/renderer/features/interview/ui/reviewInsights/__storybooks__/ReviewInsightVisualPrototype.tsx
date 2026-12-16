// 中文：面试者单卡复盘的高保真视觉原型，直接复用生产展示组件。
import { CandidateCardReviewInsight } from '../CandidateCardReviewInsight';
import { CandidateReviewState } from '../CandidateReviewState';
import {
  buildCandidateCardDisplayModel,
  candidateCardReviewFixtures,
} from './singleCardReadyFixtures';
import { EMPTY_CARD_DISPLAY_MODEL } from './singleCardStateFixtures';

/** 中文：单卡复盘原型覆盖的用户可见状态。 */
export type ReviewInsightPrototypeState =
  | 'ready'
  | 'generating'
  | 'partial'
  | 'empty'
  | 'error';

/** 中文：单卡复盘原型的展示参数。 */
export interface ReviewInsightVisualPrototypeProps {
  /** 中文：当前原型展示的复盘结果状态。 */
  state: ReviewInsightPrototypeState;
  /** 中文：用于比较不同分数档位下的信息层级。 */
  scoreLevel?: 'high' | 'medium' | 'low';
  /** 中文：空态或错误态点击主要操作时触发的演示回调。 */
  onRetry?: () => void;
}

/** 中文：原型固定展示的题目身份和业务操作文案。 */
const REVIEW_TEXT = {
  questionTitle: '跨团队协作冲突处理',
  regenerate: '重新生成复盘',
  retry: '重试复盘',
  start: '开始生成复盘',
  title: '单题复盘',
} as const;

const ACTION_CLASS =
  'inline-flex h-9 items-center gap-1.5 rounded-md border border-violet-300/20 bg-violet-300/12 px-3.5 text-xs font-medium text-violet-100 transition hover:bg-violet-300/20 hover:text-white';

/** 中文：渲染面试者单卡复盘的所见即所得视觉原型。 */
export const ReviewInsightVisualPrototype = ({
  state,
  scoreLevel = 'medium',
  onRetry,
}: ReviewInsightVisualPrototypeProps) => {
  const fixture = candidateCardReviewFixtures[scoreLevel];
  const cardContext = {
    order: 3,
    questionTitle: REVIEW_TEXT.questionTitle,
  };

  if (state === 'ready' || state === 'partial') {
    return (
      <div
        data-review-visual-production-state={state}
        data-review-visual-prototype
        data-review-visual-state={state}
      >
        <CandidateCardReviewInsight
          cardContext={cardContext}
          derived={fixture.derived}
          displayModel={buildCandidateCardDisplayModel(fixture)}
          headerAction={
            <button className={ACTION_CLASS} type="button">
              {REVIEW_TEXT.regenerate}
            </button>
          }
          incompleteState={
            state === 'partial'
              ? { completeness: 72, kind: 'insight' }
              : undefined
          }
          missingSections={state === 'partial' ? ['full-rewrite'] : []}
          review={fixture.output}
          status={state}
          title={REVIEW_TEXT.title}
        />
      </div>
    );
  }

  if (state === 'generating') {
    return (
      <div
        data-review-visual-production-state={state}
        data-review-visual-prototype
        data-review-visual-state={state}
      >
        <CandidateCardReviewInsight
          cardContext={cardContext}
          displayModel={EMPTY_CARD_DISPLAY_MODEL}
          headerAction={
            <button className={ACTION_CLASS} type="button">
              {REVIEW_TEXT.regenerate}
            </button>
          }
          status="generating"
          title={REVIEW_TEXT.title}
        />
      </div>
    );
  }

  const isError = state === 'error';
  return (
    <div
      data-review-visual-error={isError ? true : undefined}
      data-review-visual-empty={state === 'empty' ? true : undefined}
      data-review-visual-production-state={state}
      data-review-visual-prototype
      data-review-visual-state={state}
    >
      <CandidateReviewState
        cardContext={cardContext}
        headerAction={
          <button className={ACTION_CLASS} onClick={onRetry} type="button">
            {isError ? REVIEW_TEXT.retry : REVIEW_TEXT.start}
          </button>
        }
        scope="card"
        state={state}
        title={REVIEW_TEXT.title}
      />
    </div>
  );
};
