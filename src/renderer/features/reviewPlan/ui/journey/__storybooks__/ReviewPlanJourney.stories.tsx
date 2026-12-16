// 从整轮复盘或复习中心进入复习功能的关键页面联动验收入口。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import { reviewPlanOverviewReadyFixture } from 'renderer/videoStories/review-plan/shared';
import type {
  CardGrowthDisplayModel,
  PlanAdjustmentDisplayModel,
  PracticeCardDisplayModel,
  ReviewDirectionSectionDisplayModel,
  ReviewPlanOverviewDisplayModel,
} from '../../../model/reviewPlanDisplayModels';
import {
  approvalRequiredAdjustmentFixture,
  autoAppliedAdjustmentFixture,
} from '../../adjustment/__storybooks__/planAdjustmentReadyFixtures';
import {
  checkpointErrorAdjustmentFixture,
  recoveringAdjustmentFixture,
  rejectedAdjustmentFixture,
  requestTimeoutAdjustmentFixture,
  versionConflictAdjustmentFixture,
} from '../../adjustment/__storybooks__/planAdjustmentStateFixtures';
import { reviewDirectionReadyFixture } from '../../directions/__storybooks__/reviewDirectionReadyFixture';
import {
  reviewDirectionEmptyFixture,
  reviewDirectionErrorFixture,
  reviewDirectionLoadingFixture,
  reviewDirectionPartialFixture,
  reviewDirectionStaleFixture,
} from '../../directions/__storybooks__/reviewDirectionStateFixtures';
import { cardGrowthReadyFixture } from '../../growth/__storybooks__/cardGrowthReadyFixture';
import {
  cardGrowthNoScoreFixture,
  cardGrowthPartialScoreFixture,
  cardGrowthSingleScoreFixture,
  cardGrowthUnscheduledFixture,
} from '../../growth/__storybooks__/cardGrowthStateFixtures';
import {
  reviewPlanAdjustmentFixture,
  reviewPlanBlockedIncompleteFixture,
  reviewPlanCompletedFixture,
  reviewPlanGeneratingFixture,
  reviewPlanGenerationFailedFixture,
  reviewPlanNoTasksFixture,
  reviewPlanOverdueFixture,
  reviewPlanPartialAiFixture,
  reviewPlanPausedFixture,
  reviewPlanUsableIncompleteFixture,
} from '../../overview/__storybooks__/reviewPlanOverviewStateFixtures';
import {
  practiceCardDeviceMissingFixture,
  practiceCardRealtimeSttOccupiedFixture,
  practiceCardRecognitionFailedFixture,
  practiceCardReviewFailedFixture,
  practiceCardReviewGeneratingSaveBlockedFixture,
  practiceCardSpeechUnavailableFixture,
} from '../../practice/__storybooks__/practiceCardAbnormalFixtures';
import {
  practiceCardContinuousReadyFixture,
  practiceCardReviewGeneratingFixture,
  practiceCardReviewReadyFixture,
} from '../../practice/__storybooks__/practiceCardReadyFixtures';
import {
  type ReviewPlanJourneyEntrySource,
  ReviewPlanJourneyHarness,
} from './ReviewPlanJourneyHarness';

type DirectionState =
  | 'ready'
  | 'loading'
  | 'partial'
  | 'stale'
  | 'empty'
  | 'error';
type OverviewState =
  | 'ready'
  | 'usable_incomplete'
  | 'blocked_incomplete'
  | 'generating'
  | 'generation_failed'
  | 'no_tasks'
  | 'overdue'
  | 'partial_ai'
  | 'paused'
  | 'completed';
type PracticeState =
  | 'ready'
  | 'review_generating'
  | 'review_ready'
  | 'review_failed'
  | 'speech_unavailable'
  | 'device_missing'
  | 'recognition_failed'
  | 'save_blocked'
  | 'realtime_stt_occupied';
type GrowthState =
  | 'ready'
  | 'partial_score'
  | 'single_score'
  | 'no_score'
  | 'unscheduled';
type AdjustmentState =
  | 'applied'
  | 'approval_required'
  | 'conflict'
  | 'rejected'
  | 'timeout'
  | 'recovering'
  | 'checkpoint_error';

/** 联动 Story 控件参数；各状态只替换对应页面数据，不重做布局。 */
interface ReviewPlanJourneyStoryProps {
  /** 首次展示整轮复盘入口还是顶层复习入口。 */
  entrySource: ReviewPlanJourneyEntrySource;
  /** 复习方向页面状态。 */
  directionState: DirectionState;
  /** 计划总览页面状态。 */
  overviewState: OverviewState;
  /** 未揭晓 Practice 页面状态。 */
  practiceState: PracticeState;
  /** 揭晓后卡片成长页面状态。 */
  growthState: GrowthState;
  /** 计划调整详情状态。 */
  adjustmentState: AdjustmentState;
}

const DIRECTION_MODELS: Record<
  DirectionState,
  ReviewDirectionSectionDisplayModel
> = {
  ready: reviewDirectionReadyFixture,
  loading: reviewDirectionLoadingFixture,
  partial: reviewDirectionPartialFixture,
  stale: reviewDirectionStaleFixture,
  empty: reviewDirectionEmptyFixture,
  error: reviewDirectionErrorFixture,
};

const OVERVIEW_MODELS: Record<OverviewState, ReviewPlanOverviewDisplayModel> = {
  ready: {
    ...reviewPlanOverviewReadyFixture,
    adjustment: reviewPlanAdjustmentFixture.adjustment,
  },
  usable_incomplete: reviewPlanUsableIncompleteFixture,
  blocked_incomplete: reviewPlanBlockedIncompleteFixture,
  generating: reviewPlanGeneratingFixture,
  generation_failed: reviewPlanGenerationFailedFixture,
  no_tasks: reviewPlanNoTasksFixture,
  overdue: reviewPlanOverdueFixture,
  partial_ai: reviewPlanPartialAiFixture,
  paused: reviewPlanPausedFixture,
  completed: reviewPlanCompletedFixture,
};

const PRACTICE_MODELS: Record<PracticeState, PracticeCardDisplayModel> = {
  ready: practiceCardContinuousReadyFixture,
  review_generating: practiceCardReviewGeneratingFixture,
  review_ready: practiceCardReviewReadyFixture,
  review_failed: practiceCardReviewFailedFixture,
  speech_unavailable: practiceCardSpeechUnavailableFixture,
  device_missing: practiceCardDeviceMissingFixture,
  recognition_failed: practiceCardRecognitionFailedFixture,
  save_blocked: practiceCardReviewGeneratingSaveBlockedFixture,
  realtime_stt_occupied: practiceCardRealtimeSttOccupiedFixture,
};

const GROWTH_MODELS: Record<GrowthState, CardGrowthDisplayModel> = {
  ready: cardGrowthReadyFixture,
  partial_score: cardGrowthPartialScoreFixture,
  single_score: cardGrowthSingleScoreFixture,
  no_score: cardGrowthNoScoreFixture,
  unscheduled: cardGrowthUnscheduledFixture,
};

const ADJUSTMENT_MODELS: Record<AdjustmentState, PlanAdjustmentDisplayModel> = {
  applied: autoAppliedAdjustmentFixture,
  approval_required: approvalRequiredAdjustmentFixture,
  conflict: versionConflictAdjustmentFixture,
  rejected: rejectedAdjustmentFixture,
  timeout: requestTimeoutAdjustmentFixture,
  recovering: recoveringAdjustmentFixture,
  checkpoint_error: checkpointErrorAdjustmentFixture,
};

/** 把 Story 控件选择映射为各已验收模块的生产展示模型。 */
const ReviewPlanJourneyStory = (
  /** 只影响联动预览的数据状态参数。 */ {
    entrySource,
    directionState,
    overviewState,
    practiceState,
    growthState,
    adjustmentState,
  }: ReviewPlanJourneyStoryProps
) => (
  <ReviewPlanJourneyHarness
    adjustmentModel={ADJUSTMENT_MODELS[adjustmentState]}
    directionModel={DIRECTION_MODELS[directionState]}
    entrySource={entrySource}
    growthModel={GROWTH_MODELS[growthState]}
    overviewModel={OVERVIEW_MODELS[overviewState]}
    practiceModel={PRACTICE_MODELS[practiceState]}
  />
);

const meta = {
  title: 'Renderer/ReviewPlan/Journey/ReviewPlanJourney',
  component: ReviewPlanJourneyStory,
  args: {
    entrySource: 'session_review',
    directionState: 'ready',
    overviewState: 'ready',
    practiceState: 'ready',
    growthState: 'ready',
    adjustmentState: 'applied',
  },
  argTypes: {
    entrySource: {
      control: 'inline-radio',
      options: ['session_review', 'review_center'],
    },
    directionState: {
      control: 'select',
      options: ['ready', 'loading', 'partial', 'stale', 'empty', 'error'],
    },
    overviewState: {
      control: 'select',
      options: [
        'ready',
        'usable_incomplete',
        'blocked_incomplete',
        'generating',
        'generation_failed',
        'no_tasks',
        'overdue',
        'partial_ai',
        'paused',
        'completed',
      ],
    },
    practiceState: {
      control: 'select',
      options: [
        'ready',
        'review_generating',
        'review_ready',
        'review_failed',
        'speech_unavailable',
        'device_missing',
        'recognition_failed',
        'save_blocked',
        'realtime_stt_occupied',
      ],
    },
    growthState: {
      control: 'select',
      options: [
        'ready',
        'partial_score',
        'single_score',
        'no_score',
        'unscheduled',
      ],
    },
    adjustmentState: {
      control: 'select',
      options: [
        'applied',
        'approval_required',
        'conflict',
        'rejected',
        'timeout',
        'recovering',
        'checkpoint_error',
      ],
    },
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
        className="min-h-screen bg-[var(--ui-surface-base)] text-[var(--ui-text-primary)]"
      >
        <Story />
      </ThemeScope>
    ),
  ],
} satisfies Meta<typeof ReviewPlanJourneyStory>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 可点击走完整入口与页面流转，并通过 Controls 原位替换各模块异常态。 */
export const Interactive: Story = {};

/** 从顶层复习入口直接进入当前计划总览。 */
export const FromReviewCenter: Story = {
  args: { entrySource: 'review_center' },
};

/** 默认就展示部分 AI 洞察缺失的总览，验证核心路径仍可继续。 */
export const PartialAiJourney: Story = {
  args: { entrySource: 'review_center', overviewState: 'partial_ai' },
};
