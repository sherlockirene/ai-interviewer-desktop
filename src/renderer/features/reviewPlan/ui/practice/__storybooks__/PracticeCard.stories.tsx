// 专注复习卡正常态的 Storybook 视觉验收入口。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import type { NotificationMessage } from 'renderer/application/domain/notification/types/notificationTypes';
import { NotificationHost } from 'renderer/shared/ui';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import type { PracticeCardDisplayModel } from '../../../model/reviewPlanDisplayModels';
import { PracticeCard } from '../PracticeCard';
import type { PracticeRatingValue } from '../PracticeRatingControls';
import {
  practiceCardDeviceMissingFixture,
  practiceCardRealtimeSttOccupiedFixture,
  practiceCardRecognitionFailedFixture,
  practiceCardReviewFailedFixture,
  practiceCardReviewGeneratingSaveBlockedFixture,
  practiceCardSpeechUnavailableFixture,
} from './practiceCardAbnormalFixtures';
import {
  practiceCardBufferedReadyFixture,
  practiceCardContinuousReadyFixture,
  practiceCardEmptyAnswerRevealedFixture,
  practiceCardHistoricalAttemptFixture,
  practiceCardReviewGeneratingFixture,
  practiceCardReviewReadyFixture,
} from './practiceCardReadyFixtures';

/** 专注复习 Story 参数。 */
interface PracticeCardStoryProps {
  /** 当前 Story 使用的完整展示模型。 */
  model: PracticeCardDisplayModel;
  /** 需要验证全局消息通知时使用的现有通知数据。 */
  notification?: NotificationMessage;
}

/** 仅在 Story 内演示揭晓、编辑、录音状态与自评，不连接真实业务。 */
const PracticeCardStory = (
  /** 初始展示数据及可选全局通知。 */ {
    model: initialModel,
    notification,
  }: PracticeCardStoryProps
) => {
  const [model, setModel] = useState(initialModel);

  const updateRating = (rating: PracticeRatingValue) =>
    setModel(current => ({
      ...current,
      rating: { ...current.rating, selectedRating: rating, canSubmit: true },
    }));

  return (
    <div className="relative">
      {notification ? (
        <NotificationHost
          isInterviewBusy={false}
          messages={[notification]}
          onAction={() => undefined}
          onDismiss={() => undefined}
          onPauseAutoDismiss={() => undefined}
          onResumeAutoDismiss={() => undefined}
        />
      ) : null}
      <PracticeCard
        model={model}
        onAnswerChange={(attemptId, text) =>
          setModel(current => ({
            ...current,
            attemptHistory: {
              ...current.attemptHistory,
              items: current.attemptHistory.items.map(attempt =>
                attempt.id === attemptId
                  ? { ...attempt, answerText: text }
                  : attempt
              ),
            },
          }))
        }
        onAudioAction={() => undefined}
        onRetrySpeechAvailability={() =>
          setModel(current => ({
            ...current,
            speech: {
              ...current.speech,
              availability: 'available',
              captureStatus: 'idle',
              statusMessage: undefined,
            },
          }))
        }
        onRetryAttemptReview={attemptId =>
          setModel(current => ({
            ...current,
            attemptHistory: {
              ...current.attemptHistory,
              items: current.attemptHistory.items.map(attempt =>
                attempt.id === attemptId
                  ? { ...attempt, review: { status: 'generating' } }
                  : attempt
              ),
            },
          }))
        }
        onRevealReference={({ generateAiReview }) =>
          setModel(current => ({
            ...current,
            attemptHistory: {
              ...current.attemptHistory,
              items: current.attemptHistory.items.map(attempt =>
                attempt.id === current.attemptHistory.selectedAttemptId &&
                generateAiReview
                  ? { ...attempt, review: { status: 'generating' } }
                  : attempt
              ),
            },
            referenceVisibility: 'revealed',
          }))
        }
        onSelectAttempt={attemptId =>
          setModel(current => ({
            ...current,
            attemptHistory: {
              ...current.attemptHistory,
              selectedAttemptId: attemptId,
            },
          }))
        }
        onSelectDevice={deviceId =>
          setModel(current => ({
            ...current,
            speech: {
              ...current.speech,
              devices: current.speech.devices.map(device => ({
                ...device,
                selected: device.id === deviceId,
              })),
            },
          }))
        }
        onSelectRating={updateRating}
        onSetGenerateAiReview={enabled =>
          setModel(current => ({
            ...current,
            reviewPreference: { generateAiReview: enabled },
          }))
        }
        onSubmitAndAdvance={() => undefined}
        onSubmitBufferedAudio={() =>
          setModel(current => ({
            ...current,
            speech: { ...current.speech, recognitionStatus: 'recognizing' },
          }))
        }
        onToggleCapture={() =>
          setModel(current => ({
            ...current,
            speech: {
              ...current.speech,
              captureStatus:
                current.speech.captureStatus === 'capturing'
                  ? 'stopped'
                  : 'capturing',
            },
          }))
        }
      />
    </div>
  );
};

const meta = {
  title: 'Renderer/ReviewPlan/Practice/PracticeCard',
  component: PracticeCardStory,
  args: { model: practiceCardContinuousReadyFixture },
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
} satisfies Meta<typeof PracticeCardStory>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 长时实时转写：已完成试答，等待用户揭晓和自评。 */
export const ContinuousSessionReady: Story = {};

/** 未作答直接揭晓时，展示不推进排期与按 Again 推进的两条明确路径。 */
export const EmptyAnswerRevealed: Story = {
  args: { model: practiceCardEmptyAnswerRevealedFixture },
};

/** 累积本地音频：录制两段后等待用户提交识别。 */
export const BufferedSubmitReady: Story = {
  args: { model: practiceCardBufferedReadyFixture },
};

/** 揭晓参考答案后，当前 Attempt 的复盘在原位异步生成。 */
export const ReviewGenerating: Story = {
  args: { model: practiceCardReviewGeneratingFixture },
};

/** 当前 Attempt 的参考答案、自评与完整单卡复盘。 */
export const ReviewReady: Story = {
  args: { model: practiceCardReviewReadyFixture },
};

/** 从 Docker 切换到历史回答、历史音频和对应单卡复盘。 */
export const HistoricalAttempt: Story = {
  args: { model: practiceCardHistoricalAttemptFixture },
};

/** 设置中的语音能力不可用，手动输入和揭晓仍可继续。 */
export const SpeechCapabilityUnavailable: Story = {
  args: { model: practiceCardSpeechUnavailableFixture },
};

/** 没有输入设备时原位解释，并提供重新检测。 */
export const AudioDeviceMissing: Story = {
  args: { model: practiceCardDeviceMissingFixture },
};

/** 识别失败时明确音频已保留，可重试或直接继续。 */
export const RecognitionFailedAudioPreserved: Story = {
  args: { model: practiceCardRecognitionFailedFixture },
};

/** AI 复盘失败不阻塞自评保存，并保留补生成入口。 */
export const ReviewFailedSelfRatingAvailable: Story = {
  args: { model: practiceCardReviewFailedFixture },
};

/** 已完成自评，但 AI 复盘生成完成前不能保存推进。 */
export const ReviewGeneratingSaveBlocked: Story = {
  args: { model: practiceCardReviewGeneratingSaveBlockedFixture },
};

/** 实时 STT 占用通过既有通知解释，不派发 STT Stop。 */
export const RealtimeSttOccupied: Story = {
  args: {
    model: practiceCardRealtimeSttOccupiedFixture,
    notification: {
      code: 'practice_stt_conflict',
      createdAt: 1_784_710_800_000,
      dedupeKey: 'practice_stt_conflict',
      id: 'practice-stt-conflict',
      level: 'warning',
      message:
        '实时语音转写正在运行，无法同时开始复习录音。请先结束实时转写后再试；当前会话不会被打断。',
      ttlMs: null,
    },
  },
};
