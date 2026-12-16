// 独立专注复习页未揭晓与揭晓成长态的 Storybook 验收入口。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import i18n from 'i18n';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import type { ThemePreferences } from 'renderer/shared/ui/theme/themeTypes';
import type { CardGrowthDisplayModel } from '../../../model/reviewPlanDisplayModels';
import { CardGrowthDetail } from '../../growth/CardGrowthDetail';
import { cardGrowthReadyFixture } from '../../growth/__storybooks__/cardGrowthReadyFixture';
import { cardGrowthBeforeRevealFixture } from '../../growth/__storybooks__/cardGrowthStateFixtures';
import type { PracticeRatingValue } from '../../practice/PracticeRatingControls';
import 'renderer/pages/ReviewPracticeQuestionFirst.css';
import { ReviewPracticePageShell } from '../ReviewPracticePageShell';

/** 独立专注页 Story 参数。 */
interface ReviewPracticePageStoryProps {
  /** 初始使用的 Practice/Growth 一体化展示模型。 */
  model: CardGrowthDisplayModel;
  /** 视觉验收用主题偏好，不连接真实设置存储。 */
  themePreferences?: ThemePreferences;
}

/** 在独立页面壳内演示揭晓、回答编辑和历次回答切换。 */
const ReviewPracticePageStory = ({
  model: initialModel,
}: ReviewPracticePageStoryProps) => {
  const [model, setModel] = useState(initialModel);
  const practice = model.practice;

  const updateRating = (rating: PracticeRatingValue) =>
    setModel(current => ({
      ...current,
      practice: {
        ...current.practice,
        rating: {
          ...current.practice.rating,
          canSubmit: true,
          selectedRating: rating,
        },
      },
    }));

  return (
    <ReviewPracticePageShell
      currentCardNumber={practice.queueProgress.current}
      isReturning={false}
      onReturnToOverview={() => undefined}
      planTitle="某B后端 · 系统设计强化"
      practiceModeLabel="正式复习 · 稳定队列"
      practiceLayout="question-first"
      remainingMinutes={practice.queueProgress.remainingMinutes}
      totalCardCount={practice.queueProgress.total}
    >
      <CardGrowthDetail
        model={model}
        onAnswerChange={(attemptId, text) =>
          setModel(current => ({
            ...current,
            practice: {
              ...current.practice,
              attemptHistory: {
                ...current.practice.attemptHistory,
                items: current.practice.attemptHistory.items.map(attempt =>
                  attempt.id === attemptId
                    ? { ...attempt, answerText: text }
                    : attempt
                ),
              },
            },
          }))
        }
        onAudioAction={() => undefined}
        onPausePractice={() => undefined}
        onRetryAttemptReview={() => undefined}
        onRetrySpeechAvailability={() => undefined}
        onRevealReference={() => setModel(cardGrowthReadyFixture)}
        onSelectAttempt={attemptId =>
          setModel(current => ({
            ...current,
            practice: {
              ...current.practice,
              attemptHistory: {
                ...current.practice.attemptHistory,
                selectedAttemptId: attemptId,
              },
            },
          }))
        }
        onSelectDevice={() => undefined}
        onSelectRating={updateRating}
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
  );
};

const meta = {
  title: 'Renderer/ReviewPlan/PracticePage/ReviewPracticePageShell',
  component: ReviewPracticePageStory,
  args: { model: cardGrowthBeforeRevealFixture },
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
        className="relative h-screen w-screen overflow-hidden bg-[var(--ui-surface-base)] text-[var(--ui-text-primary)]"
      >
        <div className="pointer-events-none absolute left-3 top-[18px] z-50 flex gap-2">
          <span className="h-3 w-3 rounded-full bg-red-400/90" />
          <span className="h-3 w-3 rounded-full bg-amber-300/90" />
          <span className="h-3 w-3 rounded-full bg-emerald-400/90" />
        </div>
        <Story />
      </ThemeScope>
    ),
  ],
} satisfies Meta<typeof ReviewPracticePageStory>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 尚未揭晓参考答案，保留完整试答、语音与音频证据交互。 */
export const Unrevealed: Story = {};

/** 揭晓后在同一页面展示成长概览、历史回答和单卡复盘。 */
export const RevealedGrowth: Story = {
  args: { model: cardGrowthReadyFixture },
};
