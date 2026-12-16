// 中文：用正式复习组件验证揭晓前的桌面专注布局，不复制业务交互。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import i18n from 'i18n';
import type { CardGrowthDisplayModel } from 'renderer/features/reviewPlan/model/reviewPlanDisplayModels';
import { CardGrowthDetail } from 'renderer/features/reviewPlan/ui/growth/CardGrowthDetail';
import { cardGrowthReadyFixture } from 'renderer/features/reviewPlan/ui/growth/__storybooks__/cardGrowthReadyFixture';
import { cardGrowthBeforeRevealFixture } from 'renderer/features/reviewPlan/ui/growth/__storybooks__/cardGrowthStateFixtures';
import type { PracticeRatingValue } from 'renderer/features/reviewPlan/ui/practice/PracticeRatingControls';
import { ReviewPracticePageShell } from 'renderer/features/reviewPlan/ui/practicePage/ReviewPracticePageShell';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import type { ThemePreferences } from 'renderer/shared/ui/theme/themeTypes';
import './reviewPracticeBeforeReveal.css';

/** 清空演示回答，并把队列定位到第一张卡，呈现刚进入练习的状态。 */
const firstCardFixture: CardGrowthDisplayModel = {
  ...cardGrowthBeforeRevealFixture,
  practice: {
    ...cardGrowthBeforeRevealFixture.practice,
    card: {
      ...cardGrowthBeforeRevealFixture.practice.card,
      audioBindings: {
        ...cardGrowthBeforeRevealFixture.practice.card.audioBindings,
        questionSource: [],
      },
    },
    queueProgress: { current: 1, remainingMinutes: 20, total: 5 },
    attemptHistory: {
      ...cardGrowthBeforeRevealFixture.practice.attemptHistory,
      items: cardGrowthBeforeRevealFixture.practice.attemptHistory.items.map(
        attempt =>
          attempt.isCurrent
            ? {
                ...attempt,
                answerText: '',
                audioBindings: {
                  ...attempt.audioBindings,
                  candidateAnswerSource: [],
                },
              }
            : attempt
      ),
    },
  },
};

interface ReviewPracticeBeforeRevealProps {
  layout: 'question-first' | 'split';
  model: CardGrowthDisplayModel;
  themePreferences?: ThemePreferences;
}

const ReviewPracticeBeforeReveal = ({
  layout,
  model: initialModel,
}: ReviewPracticeBeforeRevealProps) => {
  const [model, setModel] = useState(initialModel);
  const practice = model.practice;

  const updateAnswer = (attemptId: string, answerText: string) => {
    setModel(current => ({
      ...current,
      practice: {
        ...current.practice,
        attemptHistory: {
          ...current.practice.attemptHistory,
          items: current.practice.attemptHistory.items.map(attempt =>
            attempt.id === attemptId ? { ...attempt, answerText } : attempt
          ),
        },
      },
    }));
  };

  return (
    <div
      className="review-practice-before-reveal"
      data-practice-layout={layout}
      data-review-practice-before-reveal
    >
      <ReviewPracticePageShell
        currentCardNumber={practice.queueProgress.current}
        isReturning={false}
        onReturnToOverview={() => undefined}
        planTitle="缓存一致性强化"
        practiceModeLabel="正式复习 · 专注练习"
        remainingMinutes={practice.queueProgress.remainingMinutes}
        totalCardCount={practice.queueProgress.total}
      >
        <CardGrowthDetail
          model={model}
          onAnswerChange={updateAnswer}
          onAnswerDraftChange={updateAnswer}
          onAudioAction={() => undefined}
          onPausePractice={() => undefined}
          onRetryAttemptReview={() => undefined}
          onRetrySpeechAvailability={() => undefined}
          onRevealReference={() => setModel(cardGrowthReadyFixture)}
          onSelectAttempt={() => undefined}
          onSelectDevice={() => undefined}
          onSelectRating={(_rating: PracticeRatingValue) => undefined}
          onSetGenerateAiReview={enabled =>
            setModel(current => ({
              ...current,
              practice: {
                ...current.practice,
                reviewPreference: { generateAiReview: enabled },
              },
            }))
          }
          onSubmitAndAdvance={() => undefined}
          onSubmitBufferedAudio={() => undefined}
          onToggleCapture={() => undefined}
          showSessionHeader={false}
        />
      </ReviewPracticePageShell>
    </div>
  );
};

const meta = {
  title: 'Experimental/Review Practice/Before Reveal',
  component: ReviewPracticeBeforeReveal,
  args: { model: firstCardFixture },
  argTypes: {
    layout: {
      control: { type: 'inline-radio' },
      options: ['question-first', 'split'],
    },
  },
  parameters: {
    layout: 'fullscreen',
    backgrounds: { default: 'dark' },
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
        preferences={
          context.args.themePreferences ?? {
            mode: context.globals.darkMode === 'light' ? 'light' : 'dark',
            accent: 'mint',
          }
        }
        className="h-screen w-screen overflow-hidden bg-[var(--ui-surface-base)] text-[var(--ui-text-primary)]"
      >
        <Story />
      </ThemeScope>
    ),
  ],
} satisfies Meta<typeof ReviewPracticeBeforeReveal>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 题目横跨上方、回答区成为主舞台；所有操作仍由正式组件驱动。 */
export const FocusedWorkspace: Story = {
  args: { layout: 'question-first' },
};

/** 保留原有左题右答版本，便于在同一桌面画布中对比。 */
export const SplitWorkspace: Story = {
  args: { layout: 'split' },
};
