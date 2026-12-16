// 揭晓参考答案后的四级自评与保存推进控制。
import { createI18nTextProxy } from 'i18n/proxyText';
import {
  ArrowRight,
  Check,
  CircleHelp,
  Gauge,
  LoaderCircle,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import './PracticeRatingControls.css';
import type { PracticeRatingDisplayModel } from '../../model/reviewPlanDisplayModels';

/** 用户可提交的四级复习反馈。 */
export type PracticeRatingValue = NonNullable<
  PracticeRatingDisplayModel['selectedRating']
>;

/** 四级自评控制器参数。 */
export interface PracticeRatingControlsProps {
  /** 当前自评选择、可提交状态及校准说明。 */
  rating: PracticeRatingDisplayModel;
  /** 用户选择一个自评等级。 */
  onSelectRating: (rating: PracticeRatingValue) => void;
  /** 用户保存本次 Attempt 并进入队列下一张卡。 */
  onSubmitAndAdvance: () => void | Promise<void>;
  /** 用户要求的 AI 复盘是否仍在生成；生成完成前不得保存推进。 */
  isAiReviewGenerating: boolean;
  /** 空回答稍后再答，不更新正式排期。 */
  onPostponeAndAdvance: () => void;
  /** 空回答按未掌握完成，更新正式排期。 */
  onMarkUnmasteredAndAdvance: () => void;
}

const OPTION_TEXT = createI18nTextProxy(
  'reviewPlan',
  'ui.practiceRating.options',
  {
    again: { label: '重来', detail: '基本没想起' },
    hard: { label: '困难', detail: '回忆吃力' },
    good: { label: '掌握', detail: '基本完整' },
    easy: { label: '轻松', detail: '流畅准确' },
  }
);

const getOptions = () =>
  [
    {
      value: 'again',
      label: OPTION_TEXT.again.label,
      detail: OPTION_TEXT.again.detail,
      icon: RotateCcw,
    },
    {
      value: 'hard',
      label: OPTION_TEXT.hard.label,
      detail: OPTION_TEXT.hard.detail,
      icon: CircleHelp,
    },
    {
      value: 'good',
      label: OPTION_TEXT.good.label,
      detail: OPTION_TEXT.good.detail,
      icon: Gauge,
    },
    {
      value: 'easy',
      label: OPTION_TEXT.easy.label,
      detail: OPTION_TEXT.easy.detail,
      icon: Sparkles,
    },
  ] as const;

const TEXT = createI18nTextProxy('reviewPlan', 'ui.practiceRating', {
  title: '这道题复习得怎么样？',
  explanation: '选择最接近真实掌握情况的一项，系统会据此安排下次复习。',
  submit: '保存并下一张',
  waitingReview: 'AI 复盘正在生成，请耐心等待；完成后即可保存并进入下一张。',
  emptyTitle: '本次还没有作答内容',
  emptyDetail: '稍后再答不会改变排期；标记未掌握会让系统更快安排再次复习。',
  postpone: '稍后再答',
  unmastered: '标记未掌握并继续',
  audioOnly: '已保留回答音频；你仍可自评，补充文字后才能生成 AI 复盘。',
  saving: '保存中…',
  saveFailed: '保存失败，请重试。',
});

/** 使用稳定的四级反馈驱动后续 FSRS 排期，不在 UI 内计算间隔。 */
export const PracticeRatingControls = (
  /** 当前反馈状态与提交意图。 */ {
    rating,
    onSelectRating,
    onSubmitAndAdvance,
    isAiReviewGenerating,
  }: PracticeRatingControlsProps
) => {
  const options = getOptions();
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  const submit = async () => {
    if (saving) return;
    setSaving(true);
    setSaveFailed(false);
    try {
      await onSubmitAndAdvance();
    } catch {
      setSaveFailed(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="practice-rating-dock app-no-drag" data-practice-rating-controls>
      <div className="practice-rating-dock__content">
        <div className="sr-only">
          <h3 className="text-xs font-medium text-[var(--ui-text-primary)]">
            {TEXT.title}
          </h3>
          <p className="mt-1 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
            {TEXT.explanation}
          </p>
        </div>
        <fieldset
          className="practice-rating-dock__options"
          aria-label={TEXT.title}
        >
          {options.map(option => {
            const Icon = option.icon;
            const isSelected = rating.selectedRating === option.value;
            return (
              <button
                aria-pressed={isSelected}
                className="practice-rating-dock__option"
                data-practice-rating={option.value}
                disabled={saving}
                key={option.value}
                onClick={() => onSelectRating(option.value)}
                type="button"
              >
                <span className="practice-rating-dock__copy">
                  <strong>
                    <Icon aria-hidden="true" />
                    {option.label}
                  </strong>
                  <span>{option.detail}</span>
                </span>
                {isSelected ? (
                  <Check
                    aria-hidden="true"
                    className="practice-rating-dock__check"
                  />
                ) : null}
              </button>
            );
          })}
        </fieldset>
        <button
          aria-busy={saving}
          className="practice-rating-dock__submit"
          data-submit-practice
          disabled={!rating.canSubmit || isAiReviewGenerating || saving}
          onClick={() => void submit()}
          type="button"
        >
          {saving ? (
            <>
              <LoaderCircle
                aria-hidden="true"
                className="h-4 w-4 animate-spin"
              />
              {TEXT.saving}
            </>
          ) : (
            <>
              {TEXT.submit}
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </>
          )}
        </button>
      </div>
      {saveFailed ? (
        <p role="alert" className="practice-rating-dock__message">
          {TEXT.saveFailed}
        </p>
      ) : null}
      {rating.calibrationMessage ? (
        <p className="mt-2 text-[length:var(--ui-font-size-10px)] text-[var(--ui-status-warning)]">
          {rating.calibrationMessage}
        </p>
      ) : null}
      {rating.answerEvidence === 'audio_only' ? (
        <p className="mt-2 text-[length:var(--ui-font-size-10px)] text-[var(--ui-status-info)]">
          {TEXT.audioOnly}
        </p>
      ) : null}
      {isAiReviewGenerating ? (
        <output
          className="mt-2 block text-[length:var(--ui-font-size-10px)] text-[var(--ui-status-info)]"
          data-practice-review-submit-gate
        >
          {TEXT.waitingReview}
        </output>
      ) : null}
    </section>
  );
};
