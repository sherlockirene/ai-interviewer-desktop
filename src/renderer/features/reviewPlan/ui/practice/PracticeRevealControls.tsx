// 专注复习揭晓前的 AI 复盘选择与即时揭晓操作。
import { createI18nTextProxy } from 'i18n/proxyText';
import { Eye, LoaderCircle } from 'lucide-react';

/** 专注复习揭晓操作参数。 */
export interface PracticeRevealControlsProps {
  /** 当前回答文字是否足以生成 AI 复盘。 */
  canGenerateAiReview?: boolean;
  /** 揭晓时是否同时发起当前 Attempt 的 AI 复盘。 */
  generateAiReview: boolean;
  /** 用户修改 AI 复盘选择。 */
  onSetGenerateAiReview: (enabled: boolean) => void;
  /** 用户立即揭晓参考答案。 */
  onReveal: () => void;
  /** 当前阶段依赖 AI 评分时的可解释提醒。 */
  stageRequirementNotice?: string;
  isRevealing?: boolean;
  revealFailed?: boolean;
}

const TEXT = createI18nTextProxy('reviewPlan', 'ui.legacy.practiceReveal', {
  review: 'Generate this AI review too',
  revealGuide: 'When ready, compare with the reference answer',
  reveal: 'View reference answer',
  missingAnswer: 'Enter an answer to generate an AI review',
  saving: 'Saving…',
  saveFailed: 'Could not prepare your answer. Please try again.',
});

/** 让揭晓保持即时响应，并把可选 AI 成本交给用户决定。 */
export const PracticeRevealControls = ({
  canGenerateAiReview = true,
  generateAiReview,
  onSetGenerateAiReview,
  onReveal,
  stageRequirementNotice,
  isRevealing = false,
  revealFailed = false,
}: PracticeRevealControlsProps) => (
  <section className="px-4 pt-6 pb-3 text-center" data-practice-reveal-controls>
    <div className="mx-auto flex max-w-md flex-col items-center">
      <p className="text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-secondary)]">
        {TEXT.revealGuide}
      </p>
      <div
        className="mt-3 flex w-full justify-center"
        data-practice-reveal-primary
      >
        <button
          className="practice-reveal-button focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ui-action)]"
          data-reveal-practice-reference
          aria-busy={isRevealing}
          disabled={isRevealing}
          onClick={onReveal}
          type="button"
        >
          {isRevealing ? <LoaderCircle aria-hidden="true" className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" /> : <Eye aria-hidden="true" className="h-3.5 w-3.5" />}
          {isRevealing ? TEXT.saving : TEXT.reveal}
        </button>
      </div>
      <label
        className="mt-3 inline-flex w-fit cursor-pointer items-center gap-2 px-1 text-left"
        data-practice-review-option
      >
        <input
          checked={canGenerateAiReview && generateAiReview}
          className="h-3.5 w-3.5 accent-[var(--ui-action)]"
          data-generate-practice-review
          disabled={!canGenerateAiReview || isRevealing}
          onChange={event => onSetGenerateAiReview(event.currentTarget.checked)}
          type="checkbox"
        />
        <span className="text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-secondary)]">
          {canGenerateAiReview ? TEXT.review : TEXT.missingAnswer}
        </span>
      </label>
      {revealFailed ? <p role="alert" className="mt-2 text-[var(--ui-status-error)]">{TEXT.saveFailed}</p> : null}
      {stageRequirementNotice ? (
        <p className="mt-2 max-w-sm text-[length:var(--ui-font-size-9px)] leading-4 text-[var(--ui-status-warning)]">
          {stageRequirementNotice}
        </p>
      ) : null}
    </div>
  </section>
);
