// 中文：复习练习页的自评控件与实时语音草稿视觉实验。
import type { Meta, StoryObj } from '@storybook/react-vite';
import i18n from 'i18n';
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
import { CandidateAnswerEditor } from 'renderer/features/interview/ui/replayReview/CandidateAnswerEditor';
import type { PracticeSpeechDisplayModel } from 'renderer/features/reviewPlan/model/reviewPlanDisplayModels';
import { PracticeCard } from 'renderer/features/reviewPlan/ui/practice/PracticeCard';
import type { PracticeRatingValue } from 'renderer/features/reviewPlan/ui/practice/PracticeRatingControls';
import { PracticeSpeechControls } from 'renderer/features/reviewPlan/ui/practice/PracticeSpeechControls';
import { practiceCardRevealedFixture } from 'renderer/features/reviewPlan/ui/practice/__storybooks__/practiceCardReadyFixtures';
import { ReviewPracticePageShell } from 'renderer/features/reviewPlan/ui/practicePage/ReviewPracticePageShell';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import './reviewPracticeUxReview.css';

const COPY = {
  answer:
    '我会先更新数据库，再删除缓存。删除失败时通过可靠任务重试，并用对账和监控控制不一致窗口。',
  transcript:
    '实现上可以通过版本号或更新时间判断缓存是否过期，并记录补偿任务的重试次数。',
  answerPlaceholder: '输入你的回答，或开启实时转写后开始作答',
} as const;

const RATING_OPTIONS = [
  { value: 'again', label: '重来', detail: '基本没想起', icon: RotateCcw },
  { value: 'hard', label: '困难', detail: '回忆吃力', icon: CircleHelp },
  { value: 'good', label: '掌握', detail: '基本完整', icon: Gauge },
  { value: 'easy', label: '轻松', detail: '流畅准确', icon: Sparkles },
] as const;

type RatingSubmitState = 'idle' | 'saving' | 'error';

interface RatingControlsExperimentProps {
  /** 初始自评；空值展示未选择时的可提交状态。 */
  initialRating: PracticeRatingValue | null;
  /** 固定展示提交中或失败状态的故事场景。 */
  initialSubmitState?: RatingSubmitState;
  /** 模拟等待 AI 复盘完成后才允许保存的状态。 */
  isAiReviewGenerating?: boolean;
  /** 固定预览鼠标悬停或按下中的视觉反馈。 */
  interactionPreview?: {
    value: PracticeRatingValue;
    state: 'hover' | 'pressed';
  };
  /** 固定预览保存按钮的悬停或按下视觉反馈。 */
  submitPreviewState?: 'hover' | 'pressed';
}

function RatingControlsExperiment({
  initialRating,
  initialSubmitState = 'idle',
  isAiReviewGenerating = false,
  interactionPreview,
  submitPreviewState,
}: RatingControlsExperimentProps) {
  const [rating, setRating] = useState<PracticeRatingValue | null>(
    initialRating
  );
  const [submitState, setSubmitState] =
    useState<RatingSubmitState>(initialSubmitState);
  const selectedOption = RATING_OPTIONS.find(option => option.value === rating);
  const isSaving = submitState === 'saving';

  return (
    <main className="review-practice-ux-review review-practice-rating-experiment">
      <section
        className="review-practice-rating-panel"
        data-practice-rating-controls
      >
        <fieldset
          aria-describedby="practice-rating-experiment-help"
          className="review-practice-rating-panel__fieldset"
          disabled={isSaving}
        >
          <legend>这道题复习得怎么样？</legend>
          <p id="practice-rating-experiment-help">
            选择最接近真实掌握情况的一项，系统会据此安排下次复习。
          </p>
          <div className="review-practice-rating-panel__options">
            {RATING_OPTIONS.map(option => {
              const Icon = option.icon;
              return (
                <label
                  className="review-practice-rating-panel__option"
                  data-selected={rating === option.value ? 'true' : 'false'}
                  data-rating-value={option.value}
                  data-preview-state={
                    interactionPreview?.value === option.value
                      ? interactionPreview.state
                      : undefined
                  }
                  key={option.value}
                >
                  <input
                    checked={rating === option.value}
                    name="practice-rating-experiment"
                    onChange={() => {
                      setRating(option.value);
                      if (submitState === 'error') setSubmitState('idle');
                    }}
                    type="radio"
                    value={option.value}
                  />
                  <span
                    aria-hidden="true"
                    className="review-practice-rating-panel__selection-mark"
                  >
                    <Check className="h-4 w-4" />
                  </span>
                  <span className="review-practice-rating-panel__option-copy">
                    <span className="review-practice-rating-panel__option-heading">
                      <Icon aria-hidden="true" size={16} strokeWidth={1.7} />
                      <strong>{option.label}</strong>
                    </span>
                    <span>{option.detail}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div className="review-practice-rating-panel__footer">
          <div
            aria-live="polite"
            className="review-practice-rating-panel__status"
          >
            {submitState === 'error' ? (
              <span data-practice-rating-error>
                保存没有完成。评分仍保留，可以重试或调整后再提交。
              </span>
            ) : isSaving ? null : isAiReviewGenerating ? (
              <span data-practice-rating-review-pending>
                AI 复盘正在生成，完成后即可保存并继续。
              </span>
            ) : selectedOption ? (
              <span data-practice-rating-selection>
                已选：{selectedOption.label} · {selectedOption.detail}
              </span>
            ) : (
              <span>先选择一个自评等级。</span>
            )}
          </div>
          <button
            aria-busy={isSaving}
            className="review-practice-rating-panel__submit"
            data-preview-state={submitPreviewState}
            data-submit-practice
            disabled={!rating || isSaving || isAiReviewGenerating}
            onClick={() => setSubmitState('saving')}
            type="button"
          >
            {isSaving ? (
              <>
                <LoaderCircle
                  aria-hidden="true"
                  className="h-4 w-4 animate-spin"
                />
                保存中…
              </>
            ) : submitState === 'error' ? (
              <>
                重试并下一张
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </>
            ) : (
              <>
                保存并下一张
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </>
            )}
          </button>
        </div>
      </section>
    </main>
  );
}

/** 在真实复习页组件周围预览实验评分栏。 */
function RatingPageExperiment({
  initialRating,
  initialSubmitState,
  interactionPreview,
}: RatingControlsExperimentProps) {
  return (
    <div className="review-practice-rating-page-experiment">
      <ReviewPracticePageShell
        currentCardNumber={3}
        isReturning={false}
        onReturnToOverview={() => undefined}
        planTitle="缓存一致性强化"
        practiceModeLabel="正式复习 · 专注练习"
        remainingMinutes={16}
        totalCardCount={5}
      >
        <PracticeCard
          model={practiceCardRevealedFixture}
          onAnswerChange={() => undefined}
          onAudioAction={() => undefined}
          onRetryAttemptReview={() => undefined}
          onRetrySpeechAvailability={() => undefined}
          onRevealReference={() => undefined}
          onSelectAttempt={() => undefined}
          onSelectDevice={() => undefined}
          onSelectRating={() => undefined}
          onSetGenerateAiReview={() => undefined}
          onSubmitAndAdvance={() => undefined}
          onSubmitBufferedAudio={() => undefined}
          onToggleCapture={() => undefined}
        />
      </ReviewPracticePageShell>
      <RatingControlsExperiment
        initialRating={initialRating}
        initialSubmitState={initialSubmitState}
        interactionPreview={interactionPreview}
      />
    </div>
  );
}

const createSpeechModel = (
  /** 当前实验中的录音生命周期。 */ captureStatus: 'capturing' | 'stopped',
  /** 连续识别中尚未 final 的草稿。 */ partialTranscript?: string
): PracticeSpeechDisplayModel => ({
  availability: 'available',
  captureStatus,
  devices: [{ id: 'built-in', label: '内置麦克风', selected: true }],
  mode: 'continuous_session',
  partialTranscript,
  recognitionStatus: 'idle',
});

interface SpeechDraftExperimentProps {
  /** 展示实时 partial，或已经自动并入正文的 final 状态。 */ stage:
    | 'partial'
    | 'final';
}

function SpeechDraftExperiment({ stage }: SpeechDraftExperimentProps) {
  const provisionalTranscript = stage === 'partial' ? COPY.transcript : '';
  const [answer, setAnswer] = useState(
    stage === 'final' ? `${COPY.answer}\n\n${COPY.transcript}` : COPY.answer
  );
  const speech = createSpeechModel(
    stage === 'partial' ? 'capturing' : 'stopped',
    provisionalTranscript || undefined
  );

  return (
    <main className="review-practice-ux-review review-practice-draft-experiment">
      <div className="review-practice-ux-review__intro">
        <p>答案揭晓前 · 实时转写</p>
        <h1>
          {stage === 'partial'
            ? '临时识别文字留在回答编辑区'
            : '识别完成后自动写入回答正文'}
        </h1>
        <span>
          {stage === 'partial'
            ? '沿用主页 pending 的轻量临时文本样式。'
            : 'final 文本随识别结果自动加入正文。'}
        </span>
      </div>

      <section className="review-practice-answer-composer">
        <CandidateAnswerEditor
          audioEvidence={
            <PracticeSpeechControls
              onAutoSubmitBufferedAudio={() => undefined}
              onClearBufferedAudio={() => undefined}
              onPreviewBufferedAudio={() => undefined}
              onRetryAvailability={() => undefined}
              onSelectDevice={() => undefined}
              onSubmitBufferedAudio={() => undefined}
              onToggleCapture={() => undefined}
              speech={speech}
            />
          }
          cardId="review-practice-ux-experiment"
          onDraftChange={(_cardId, text) => setAnswer(text)}
          onSave={(_cardId, text) => setAnswer(text)}
          partialTranscript={provisionalTranscript}
          placeholder={COPY.answerPlaceholder}
          title="你的回答"
          value={answer}
        />
      </section>
    </main>
  );
}

const meta = {
  title: 'Experimental/复习练习/UI UX 收口',
  parameters: {
    layout: 'fullscreen',
    viewport: {
      options: {
        reviewDesktop: {
          name: 'Desktop App · 1600 × 900',
          styles: { width: '1600px', height: '900px' },
          type: 'desktop',
        },
      },
    },
  },
  loaders: [
    async () => {
      await i18n.changeLanguage('zh-CN');
      return {};
    },
  ],
  globals: { viewport: { value: 'reviewDesktop', isRotated: false } },
  decorators: [
    (Story, context) => (
      <ThemeScope
        preferences={{
          mode: context.globals.darkMode === 'light' ? 'light' : 'dark',
          accent:
            context.globals.accent === 'blue' ||
            context.globals.accent === 'violet'
              ? context.globals.accent
              : 'mint',
        }}
        className="min-h-screen bg-[var(--ui-surface-base)] text-[var(--ui-text-primary)]"
      >
        <Story />
      </ThemeScope>
    ),
  ],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const SelectedRating: Story = {
  name: '答案揭晓后 · 已选中待提交',
  render: () => <RatingControlsExperiment initialRating="hard" />,
};

export const FullPageRating: Story = {
  name: '完整复习页面 · 悬浮评分栏',
  render: () => <RatingPageExperiment initialRating="hard" />,
};

export const FullPageRatingHover: Story = {
  name: '完整复习页面 · 已选择与悬停',
  render: () => (
    <RatingPageExperiment
      initialRating="hard"
      interactionPreview={{ state: 'hover', value: 'good' }}
    />
  ),
};

export const FullPageRatingUnselected: Story = {
  name: '完整复习页面 · 未选择',
  render: () => <RatingPageExperiment initialRating={null} />,
};

export const FullPageRatingSaving: Story = {
  name: '完整复习页面 · 保存中',
  render: () => (
    <RatingPageExperiment initialRating="easy" initialSubmitState="saving" />
  ),
};

export const FullPageRatingPressed: Story = {
  name: '完整复习页面 · 按下中的反馈',
  render: () => (
    <RatingPageExperiment
      initialRating="hard"
      interactionPreview={{ state: 'pressed', value: 'good' }}
    />
  ),
};

export const RatingUnselected: Story = {
  name: '答案揭晓后 · 尚未选择',
  render: () => <RatingControlsExperiment initialRating={null} />,
};

export const RatingHover: Story = {
  name: '答案揭晓后 · 悬停与已选状态并存',
  render: () => (
    <RatingControlsExperiment
      initialRating="hard"
      interactionPreview={{ state: 'hover', value: 'good' }}
    />
  ),
};

export const RatingPressed: Story = {
  name: '答案揭晓后 · 按下中的瞬时反馈',
  render: () => (
    <RatingControlsExperiment
      initialRating="hard"
      interactionPreview={{ state: 'pressed', value: 'good' }}
    />
  ),
};

export const RatingSubmitHover: Story = {
  name: '答案揭晓后 · 保存按钮悬停',
  render: () => (
    <RatingControlsExperiment initialRating="hard" submitPreviewState="hover" />
  ),
};

export const RatingReleasedSelected: Story = {
  name: '答案揭晓后 · 松开后仍保留选中',
  render: () => <RatingControlsExperiment initialRating="easy" />,
};

export const RatingSubmitting: Story = {
  name: '答案揭晓后 · 正在保存',
  render: () => (
    <RatingControlsExperiment
      initialRating="hard"
      initialSubmitState="saving"
    />
  ),
};

export const RatingSaveFailed: Story = {
  name: '答案揭晓后 · 保存失败可重试',
  render: () => (
    <RatingControlsExperiment initialRating="hard" initialSubmitState="error" />
  ),
};

export const RatingWaitingForReview: Story = {
  name: '答案揭晓后 · 等待 AI 复盘',
  render: () => (
    <RatingControlsExperiment initialRating="hard" isAiReviewGenerating />
  ),
};

export const InlineSpeechDraft: Story = {
  name: '答案揭晓前 · 临时转写草稿',
  render: () => <SpeechDraftExperiment stage="partial" />,
};

export const SpeechCommitted: Story = {
  name: '答案揭晓前 · final 自动写入正文',
  render: () => <SpeechDraftExperiment stage="final" />,
};
