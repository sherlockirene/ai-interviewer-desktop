// 复习计划总览正常态的 Storybook 视觉验收入口。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import type { ThemePreferences } from 'renderer/shared/ui/theme/themeTypes';
import { reviewPlanOverviewReadyFixture } from 'renderer/videoStories/review-plan/shared';
import { buildReviewPlanOverviewViewState } from '../../../model/reviewPlanOverviewViewState';
import { ReviewPlanOverview } from '../ReviewPlanOverview';
import {
  afterPracticeRefreshFixture,
  aiCoverageGapDiagnosisFixture,
  aiScoreDeclineDiagnosisFixture,
  beforePracticeRefreshFixture,
  progressCheckpointDiagnosisFixture,
  queueOverloadDiagnosisFixture,
  repeatedDifficultyDiagnosisFixture,
  singleRepeatedDifficultyDiagnosisFixture,
  stageStagnationDiagnosisFixture,
} from './reviewPlanDiagnosisStateFixtures';
import {
  reviewPlanAdjustmentFixture,
  reviewPlanArchivedFixture,
  reviewPlanBlockedIncompleteFixture,
  reviewPlanCompletedFixture,
  reviewPlanGeneratingFixture,
  reviewPlanGenerationFailedFixture,
  reviewPlanNoTasksFixture,
  reviewPlanOverdueFixture,
  reviewPlanPartialAiFixture,
  reviewPlanPausedFixture,
  reviewPlanTrainingPathBaselineFixture,
  reviewPlanTrainingPathCompletedFixture,
  reviewPlanTrainingPathExamFailedFixture,
  reviewPlanTrainingPathExamFixture,
  reviewPlanTrainingPathFocusFixture,
  reviewPlanTrainingPathReadyFixture,
  reviewPlanUsableIncompleteFixture,
} from './reviewPlanOverviewStateFixtures';

/** 复习总览 Story 参数。 */
interface ReviewPlanOverviewStoryProps {
  /** 当前 Story 使用的完整展示模型。 */
  model: typeof reviewPlanOverviewReadyFixture;
  /** 是否模拟存在尚未完成的活动会话。 */
  hasResumableSession?: boolean;
  /** 视觉验收用偏好，不连接真实设置存储。 */
  themePreferences?: ThemePreferences;
}

/** 在纯展示数据上演示计划切换和队列操作，不连接真实服务。 */
const ReviewPlanOverviewStory = (
  /** 当前视觉状态。 */ {
    model: initialModel,
    hasResumableSession = false,
  }: ReviewPlanOverviewStoryProps
) => {
  const [selectedPlanId, setSelectedPlanId] = useState(initialModel.plan.id);
  const selectedPlan = initialModel.availablePlans.find(
    plan => plan.id === selectedPlanId
  );
  const model = selectedPlan
    ? {
        ...initialModel,
        plan: {
          ...initialModel.plan,
          id: selectedPlan.id,
          title: selectedPlan.title,
          statusLabel: selectedPlan.statusLabel,
        },
      }
    : initialModel;
  const isTrainingPathReady =
    initialModel.plan.currentStageLabel === '重点强化';
  const isTrainingPathCompleted =
    initialModel.nextAction.actionLabel === '开始巩固练习';

  return (
    <ReviewPlanOverview
      model={model}
      viewState={buildReviewPlanOverviewViewState({
        hasResumableSession,
        model,
      })}
      onArchivePlan={() => undefined}
      onCreatePlan={() => undefined}
      onDeletePlan={() => undefined}
      onOpenAdjustment={() => undefined}
      onOpenCard={() => undefined}
      onPausePlan={() => undefined}
      onRegeneratePlan={() => undefined}
      onResumePlan={() => undefined}
      onRestorePlan={() => undefined}
      onRetryEvaluation={() => undefined}
      onSelectPlan={setSelectedPlanId}
      onResumeReview={hasResumableSession ? () => undefined : undefined}
      onRestartReview={hasResumableSession ? () => undefined : undefined}
      onStartReinforcement={
        isTrainingPathReady && !isTrainingPathCompleted
          ? undefined
          : () => undefined
      }
      onStartReview={() => undefined}
    />
  );
};

const meta = {
  title: 'Renderer/ReviewPlan/Overview/ReviewPlanOverview',
  component: ReviewPlanOverviewStory,
  args: { model: reviewPlanTrainingPathReadyFixture },
  parameters: {
    layout: 'fullscreen',
    backgrounds: { default: 'dark' },
  },
  decorators: [
    (Story, context) => (
      <ThemeScope
        preferences={
          context.args.themePreferences ?? {
            mode: context.globals.darkMode === 'light' ? 'light' : 'dark',
            accent: 'mint',
          }
        }
        className="h-screen overflow-x-hidden overflow-y-auto bg-[var(--ui-surface-base)] p-4 text-[var(--ui-text-primary)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <Story />
      </ThemeScope>
    ),
  ],
} satisfies Meta<typeof ReviewPlanOverviewStory>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 当前阶段唯一需要验收的复习总览正常态。 */
export const Ready: Story = {};

/** 六种整页配色均复用正式组件、相同数据与中央色表。 */
export const LightMint: Story = {
  args: { themePreferences: { mode: 'light', accent: 'mint' } },
};
export const DarkMint: Story = {
  args: { themePreferences: { mode: 'dark', accent: 'mint' } },
};
export const LightBlue: Story = {
  args: { themePreferences: { mode: 'light', accent: 'blue' } },
};
export const DarkBlue: Story = {
  args: { themePreferences: { mode: 'dark', accent: 'blue' } },
};
export const LightViolet: Story = {
  args: { themePreferences: { mode: 'light', accent: 'violet' } },
};
export const DarkViolet: Story = {
  args: { themePreferences: { mode: 'dark', accent: 'violet' } },
};

/** 基线摸底进行中：首次作答队列与后续关卡保持锁定。 */
export const TrainingPathBaseline: Story = {
  args: { model: reviewPlanTrainingPathBaselineFixture },
};

/** 重点强化混合完成态：部分门槛已达成，其余仍待完成。 */
export const TrainingPathFocus: Story = {
  args: { model: reviewPlanTrainingPathFocusFixture },
};

/** 今日建议完成后仍保留提前复习入口，并明确提示后续排期。 */
export const AheadOnly: Story = {
  args: {
    model: {
      ...reviewPlanTrainingPathReadyFixture,
      queue: reviewPlanTrainingPathReadyFixture.queue.map(item =>
        item.status === 'pending' && item.availability === 'ready'
          ? {
              ...item,
              recommendation: { kind: 'ahead' as const, dayIndex: 2 },
            }
          : item
      ),
    },
  },
};

/** 重点强化门槛达成后，只保留模拟考试主入口。 */
export const TrainingPathExam: Story = {
  args: { model: reviewPlanTrainingPathExamFixture },
};

/** 模拟考试中途退出：只显示继续模拟考试，不提供重考入口。 */
export const TrainingPathExamResumable: Story = {
  args: {
    model: reviewPlanTrainingPathExamFixture,
    hasResumableSession: true,
  },
};

/** 今日复习中断：验证继续入口、重新开始入口与预计时长的视觉层级。 */
export const ResumableTodayReview: Story = {
  args: {
    model: reviewPlanTrainingPathReadyFixture,
    hasResumableSession: true,
  },
};

/** 模拟考试失败后，仅回到未通过卡片的重点强化。 */
export const TrainingPathExamFailed: Story = {
  args: { model: reviewPlanTrainingPathExamFailedFixture },
};

/** 考试通过后保留 FSRS 排期，并提供一轮巩固入口。 */
export const TrainingPathCompleted: Story = {
  args: { model: reviewPlanTrainingPathCompletedFixture },
};

/** 最近结果跨日仍常驻，但不再显示“刚刚保存”的短期强调。 */
export const PersistedRecentResult: Story = {
  args: {
    model: {
      ...reviewPlanOverviewReadyFixture,
      completionDelta: reviewPlanOverviewReadyFixture.completionDelta
        ? {
            ...reviewPlanOverviewReadyFixture.completionDelta,
            completedAtLabel: '7 月 22 日 18:40',
            isFresh: false,
          }
        : undefined,
    },
  },
};

/** 多张卡连续困难；可展开其余题目并核对逐卡自评轨迹。 */
export const RepeatedDifficulty: Story = {
  args: { model: repeatedDifficultyDiagnosisFixture },
};

/** 单张卡连续困难；聚合标题不重复承载题目文本。 */
export const SingleRepeatedDifficulty: Story = {
  args: { model: singleRepeatedDifficultyDiagnosisFixture },
};

/** 当前阶段连续多日没有新增有效练习。 */
export const StageStagnation: Story = {
  args: { model: stageStagnationDiagnosisFixture },
};

/** 每日预算不足时由调度器顺延候选卡。 */
export const QueueOverload: Story = {
  args: { model: queueOverloadDiagnosisFixture },
};

/** 最近两次真实 AI 平均分相对前两次明显下降。 */
export const AiScoreDecline: Story = {
  args: { model: aiScoreDeclineDiagnosisFixture },
};

/** 完成态练习中的可用 AI 单卡复盘覆盖不足。 */
export const AiCoverageGap: Story = {
  args: { model: aiCoverageGapDiagnosisFixture },
};

/** 没有风险条件时展示稳定积累的进展结论。 */
export const ProgressCheckpoint: Story = {
  args: { model: progressCheckpointDiagnosisFixture },
};

/** 保存本次正式复习前的总览快照。 */
export const BeforePracticeRefresh: Story = {
  args: { model: beforePracticeRefreshFixture },
};

/** 保存本次正式复习后的总览刷新结果。 */
export const AfterPracticeRefresh: Story = {
  args: { model: afterPracticeRefreshFixture },
};

/** 非关键字段缺失但计划仍可执行。 */
export const UsableIncomplete: Story = {
  args: { model: reviewPlanUsableIncompleteFixture },
};

/** 关键结构缺失并阻止开始复习。 */
export const BlockedIncomplete: Story = {
  args: { model: reviewPlanBlockedIncompleteFixture },
};

/** 归档计划保留报告并可恢复，但不参与正式队列。 */
export const Archived: Story = {
  args: { model: reviewPlanArchivedFixture },
};

/** 已创建计划壳，完整结构仍在生成。 */
export const Generating: Story = {
  args: { model: reviewPlanGeneratingFixture },
};

/** 计划生成失败，保留输入并允许重新生成。 */
export const GenerationFailed: Story = {
  args: { model: reviewPlanGenerationFailedFixture },
};

/** 当前没有立即可复习卡，但后续 FSRS 排期和巩固入口仍然可见。 */
export const NoTasksToday: Story = {
  args: { model: reviewPlanNoTasksFixture },
};

/** 逾期卡片获得明确说明和优先行动。 */
export const Overdue: Story = { args: { model: reviewPlanOverdueFixture } };

/** AI 洞察缺失时保留确定性报告和恢复入口。 */
export const PartialAiData: Story = {
  args: { model: reviewPlanPartialAiFixture },
};

/** 暂停计划保留历史报告并提供显式恢复。 */
export const Paused: Story = { args: { model: reviewPlanPausedFixture } };

/** 完成计划冻结当前报告并提供新计划入口。 */
export const Completed: Story = {
  args: { model: reviewPlanCompletedFixture },
};

/** 重大调整等待确认且不覆盖当前计划。 */
export const AdjustmentApprovalRequired: Story = {
  args: { model: reviewPlanAdjustmentFixture },
};
