// 中文：在真实今日队列摘要材质中，对比当前热力图与时长分配桑基图。
import type { Meta, StoryObj } from '@storybook/react-vite';
import i18n from 'i18n';
import type { ReviewPlanOverviewDisplayModel } from 'renderer/features/reviewPlan/model/reviewPlanDisplayModels';
import type { ReviewQueueCardText } from 'renderer/features/reviewPlan/ui/overview/ReviewQueueCard';
import { ReviewQueueEntryActions } from 'renderer/features/reviewPlan/ui/overview/ReviewQueueEntryActions';
import { ReviewQueueGroups } from 'renderer/features/reviewPlan/ui/overview/ReviewQueueGroups';
import { ReviewQueueSummary } from 'renderer/features/reviewPlan/ui/overview/ReviewQueueSummary';
import { ReviewTodayActivityMatrix } from 'renderer/features/reviewPlan/ui/overview/ReviewTodayActivityMatrix';
import { reviewPlanTrainingPathReadyFixture } from 'renderer/features/reviewPlan/ui/overview/__storybooks__/reviewPlanOverviewStateFixtures';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import type { ThemePreferences } from 'renderer/shared/ui/theme/themeTypes';
import type { DurationChartVariant } from './ReviewQueueDurationCharts';
import { ReviewQueueDurationSummary } from './ReviewQueueDurationSummary';

type DurationVariant = 'current' | DurationChartVariant | 'empty' | 'thirty';
type ActionScenario =
  | 'start-review'
  | 'resume-review'
  | 'start-exam'
  | 'resume-exam';

interface ReviewQueueDurationStoryProps {
  variant: DurationVariant;
  actionScenario: ActionScenario;
  model: ReviewPlanOverviewDisplayModel;
  themePreferences?: ThemePreferences;
}

const CARD_LABELS: ReviewQueueCardText = {
  completed: '已完成',
  completedAt: value => `完成于 ${value}`,
  currentMemory: value => `当前记忆：${value}`,
  estimatedDuration: minutes => `预计作答 ${minutes} 分钟`,
  selfRating: value => `本次自评：${value}`,
};

const buildThirtyCardStressItems = (
  baseItems: ReviewPlanOverviewDisplayModel['queue']
) => {
  if (baseItems.length === 0) return [];
  const minuteSamples = [3, 4, 5, 6] as const;

  return Array.from({ length: 30 }, (_, index) => {
    const baseItem = baseItems[index % baseItems.length];
    if (!baseItem) return null;

    const ordinal = String(index + 1).padStart(2, '0');
    return {
      ...baseItem,
      id: `legend-stress-${ordinal}`,
      cardId: `legend-stress-${ordinal}`,
      title: `${ordinal} ${baseItem.title}`,
      estimatedMinutes: minuteSamples[index % minuteSamples.length] ?? 4,
    };
  }).filter((item): item is NonNullable<typeof item> => item !== null);
};

const ReviewQueueDurationStory = ({
  variant,
  actionScenario,
  model,
}: ReviewQueueDurationStoryProps) => {
  const readyItems =
    variant === 'empty'
      ? []
      : model.queue.filter(
          item =>
            item.availability === 'ready' &&
            item.status === 'pending' &&
            item.recommendation?.kind !== 'ahead'
        );
  const nowItems =
    variant === 'thirty' ? buildThirtyCardStressItems(readyItems) : readyItems;
  const laterItems =
    variant === 'empty'
      ? []
      : model.queue.filter(
          item => item.availability === 'later' && item.status === 'pending'
        );
  const totalMinutes = nowItems.reduce(
    (total, item) => total + item.estimatedMinutes,
    0
  );
  const empty = variant === 'empty';
  const hasResumableSession =
    actionScenario === 'resume-review' || actionScenario === 'resume-exam';
  const isExamAction =
    actionScenario === 'start-exam' || actionScenario === 'resume-exam';
  const nextAction = isExamAction
    ? {
        ...model.nextAction,
        title: '开始模拟考试',
        actionLabel: '开始模拟考试',
        action: 'exam' as const,
      }
    : model.nextAction;
  const Summary =
    variant === 'current' ? ReviewQueueSummary : ReviewQueueDurationSummary;
  const durationVariant: DurationChartVariant =
    variant === 'donut' || variant === 'cumulative'
      ? variant
      : variant === 'thirty'
        ? 'donut'
        : 'treemap';

  return (
    <main
      className="mx-auto min-h-screen max-w-[1600px] px-6 py-7"
      data-review-action-scenario={actionScenario}
      data-review-queue-duration-variant={variant}
    >
      <header className="mb-4">
        <h1 className="text-base font-semibold text-[var(--ui-text-primary)]">
          今日安排
        </h1>
        <p className="mt-1 max-w-3xl text-[length:var(--ui-font-size-11px)] leading-5 text-[var(--ui-text-subtle)]">
          正式到期卡必须现在复习；当前阶段需要补强的卡也可以提前复习，原排期时间仍会保留。
        </p>
      </header>

      <Summary
        aheadCount={0}
        completedCount={0}
        laterCount={laterItems.length}
        nowItems={nowItems}
        durationVariant={durationVariant}
        workloadLabel={`本轮将复习 ${nowItems.length} 张 · 预计 ${totalMinutes} 分钟`}
      >
        <ReviewQueueEntryActions
          canResumeReview={hasResumableSession}
          canStartReview={!empty}
          hasAheadReady={false}
          hasCompletedToday={false}
          hasResumableAheadSession={false}
          hasResumableAttempt={false}
          hasResumableSession={hasResumableSession}
          hasTodayReady={!empty}
          nextAction={nextAction}
          onStartReview={() => undefined}
          onResumeReview={() => undefined}
          onRestartReview={() => undefined}
          state={empty ? 'empty' : 'ready'}
        />
      </Summary>

      <section className="mt-6" data-duration-preview-queue>
        <h2 className="mb-2 text-[length:var(--ui-font-size-11px)] font-medium text-[var(--ui-text-primary)]">
          计划复习队列
        </h2>
        <ReviewQueueGroups
          groups={[
            {
              id: 'now',
              title: '现在复习',
              description: '已到期或当前阶段可以立即练习。',
              items: nowItems,
            },
            ...(laterItems.length > 0
              ? [
                  {
                    id: 'later',
                    title: '后续排期',
                    description: '尚未到 FSRS 排期，仅展示下次建议时间。',
                    items: laterItems,
                  },
                ]
              : []),
          ]}
          labels={CARD_LABELS}
          onOpenCard={() => undefined}
        />
      </section>

      {model.todayActivity ? (
        <ReviewTodayActivityMatrix activity={model.todayActivity} />
      ) : null}
    </main>
  );
};

const meta = {
  title: 'Experimental/Review Plan/Queue Duration',
  component: ReviewQueueDurationStory,
  args: {
    actionScenario: 'start-review',
    variant: 'treemap',
    model: reviewPlanTrainingPathReadyFixture,
  },
  argTypes: {
    variant: {
      control: { type: 'inline-radio' },
      options: ['current', 'treemap', 'donut', 'cumulative', 'thirty', 'empty'],
      labels: {
        current: '改前 · 热力图',
        treemap: '方案 A · 时长占比矩形树图',
        donut: '方案 B · 时长占比环图',
        cumulative: '方案 C · 逐题累计阶梯面积图',
        thirty: '方案 B · 30 张队列压力测试',
        empty: '空队列',
      },
    },
    actionScenario: {
      control: { type: 'inline-radio' },
      options: ['start-review', 'resume-review', 'start-exam', 'resume-exam'],
      labels: {
        'start-review': '开始复习',
        'resume-review': '继续复习 / 重新开始',
        'start-exam': '开始模拟考试',
        'resume-exam': '继续模拟考试',
      },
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
  globals: { viewport: { value: 'reviewDesktop', isRotated: false } },
  loaders: [
    async () => {
      await i18n.changeLanguage('zh-CN');
      return {};
    },
  ],
  decorators: [
    (Story, context) => (
      <ThemeScope
        preferences={
          context.args.themePreferences ?? {
            mode: context.globals.darkMode === 'light' ? 'light' : 'dark',
            accent: 'mint',
          }
        }
        className="min-h-screen bg-[var(--ui-surface-base)] text-[var(--ui-text-primary)]"
      >
        <Story />
      </ThemeScope>
    ),
  ],
} satisfies Meta<typeof ReviewQueueDurationStory>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 同一真实队列数据与实际摘要组件，展示改前热力图。 */
export const CurrentHeatmap: Story = {
  name: '改前 · 当前热力图',
  args: { variant: 'current' },
};

/** 树图以面积编码各题预计作答时间的占比。 */
export const DurationTreemap: Story = {
  name: '方案 A · 时长占比矩形树图',
  args: { variant: 'treemap' },
};

/** 环图编码逐题时长占比，旁侧明细对照题目、分钟数与占比。 */
export const DurationShareDonut: Story = {
  name: '方案 B · 时长占比环图',
  args: { variant: 'donut', actionScenario: 'start-review' },
};

/** 两个并列动作与恢复提示共享固定操作区，不改变图例行高。 */
export const ResumableReviewActions: Story = {
  name: '按钮状态 · 继续复习与重新开始',
  args: { variant: 'donut', actionScenario: 'resume-review' },
};

/** 模拟考试入口保留同一按钮槽位，验证不同文案不会挤压图表。 */
export const StartExamActions: Story = {
  name: '按钮状态 · 开始模拟考试',
  args: { variant: 'donut', actionScenario: 'start-exam' },
};

/** 未完成考试仅显示继续入口，不添加重开按钮。 */
export const ResumeExamActions: Story = {
  name: '按钮状态 · 继续模拟考试',
  args: { variant: 'donut', actionScenario: 'resume-exam' },
};

/** 以 30 张确定性样例验证图例分组与环图密度。 */
export const ThirtyCardDonutStressTest: Story = {
  name: '方案 B · 30 张队列压力测试',
  args: { variant: 'thirty' },
};

/** 阶梯面积图显示按题目顺序累加的预计用时，避免误读为成绩趋势。 */
export const CumulativeDurationArea: Story = {
  name: '方案 C · 逐题累计阶梯面积图',
  args: { variant: 'cumulative' },
};

/** 空队列仍复用同一摘要组件，检查时长区域的空态高度。 */
export const EmptyQueue: Story = {
  name: '空队列 · 稳定布局',
  args: { variant: 'empty' },
};
