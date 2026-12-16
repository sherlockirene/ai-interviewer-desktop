// 卡片成长详情正常态的 Storybook 视觉验收入口。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import type { CardGrowthDisplayModel } from '../../../model/reviewPlanDisplayModels';
import { CardGrowthDetail } from '../CardGrowthDetail';
import { cardGrowthReadyFixture } from './cardGrowthReadyFixture';
import {
  cardGrowthBeforeRevealFixture,
  cardGrowthMissingPracticeDatesFixture,
  cardGrowthNoScoreFixture,
  cardGrowthPartialScoreFixture,
  cardGrowthSingleScoreFixture,
  cardGrowthUnscheduledFixture,
} from './cardGrowthStateFixtures';

/** 卡片成长正常态 Story 参数。 */
interface CardGrowthDetailStoryProps {
  /** 当前 Story 使用的完整成长展示模型。 */
  model: CardGrowthDisplayModel;
}

/** 仅在 Story 内演示历次回答切换，不连接真实业务。 */
const CardGrowthDetailStory = ({
  model: initialModel,
}: CardGrowthDetailStoryProps) => {
  const [model, setModel] = useState(initialModel);
  const readyReview =
    cardGrowthReadyFixture.practice.attemptHistory.items[0]?.review;

  return (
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
      onRevealReference={({ generateAiReview }) =>
        setModel(current => ({
          ...current,
          practice: {
            ...current.practice,
            attemptHistory: {
              ...current.practice.attemptHistory,
              items: current.practice.attemptHistory.items.map(attempt =>
                attempt.id ===
                  current.practice.attemptHistory.selectedAttemptId &&
                generateAiReview &&
                readyReview
                  ? { ...attempt, review: readyReview }
                  : attempt
              ),
            },
            referenceVisibility: 'revealed',
          },
        }))
      }
      onSelectDevice={() => undefined}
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
      onSelectRating={() => undefined}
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
    />
  );
};

const meta = {
  title: 'Renderer/ReviewPlan/Growth/CardGrowthDetail',
  component: CardGrowthDetailStory,
  args: {
    model: cardGrowthReadyFixture,
  },
  parameters: {
    layout: 'fullscreen',
  },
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
        className="min-h-screen bg-[var(--ui-surface-base)] p-4 text-[var(--ui-text-primary)]"
      >
        <Story />
      </ThemeScope>
    ),
  ],
} satisfies Meta<typeof CardGrowthDetailStory>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 成长概览常驻，下方复用 Practice Docker 切换单次完整回答与复盘。 */
export const Ready: Story = {};

/** 点击揭晓后在同一页面展开 Growth 概览，并在下方显示 Practice 复盘详情。 */
export const RevealToGrowth: Story = {
  args: { model: cardGrowthBeforeRevealFixture },
};

/** 部分历史练习没有有效 AI 分数，曲线仅连接三个真实数据点。 */
export const PartialScoreCoverage: Story = {
  args: { model: cardGrowthPartialScoreFixture },
};

/** 只有一次有效 AI 分数，保留单点并说明暂不能形成趋势。 */
export const SingleEffectiveScore: Story = {
  args: { model: cardGrowthSingleScoreFixture },
};

/** 缺少练习时间戳时仍展示完整日期网格，不生成练习热度。 */
export const MissingPracticeDates: Story = {
  args: { model: cardGrowthMissingPracticeDatesFixture },
};

/** 没有有效 AI 分数，只替换成长图表区域并保留下方 Practice。 */
export const NoEffectiveScores: Story = {
  args: { model: cardGrowthNoScoreFixture },
};

/** 当前计划暂停，下次复习时间在概览原位解释为待排期。 */
export const ReviewUnscheduled: Story = {
  args: { model: cardGrowthUnscheduledFixture },
};
