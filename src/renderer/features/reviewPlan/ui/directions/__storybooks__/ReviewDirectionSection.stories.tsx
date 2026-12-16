// 复习方向建议正常态的 Storybook 视觉验收入口。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import type { ReviewPlanCreationDraft } from 'shared/review-plan/types';
import type { ReviewDirectionSectionDisplayModel } from '../../../model/reviewPlanDisplayModels';
import {
  PlanDestinationDialog,
  type PlanDestinationSelection,
} from '../PlanDestinationDialog';
import { ReviewDirectionSection } from '../ReviewDirectionSection';
import { reviewDirectionReadyFixture } from './reviewDirectionReadyFixture';
import {
  reviewDirectionEmptyFixture,
  reviewDirectionErrorFixture,
  reviewDirectionLoadingFixture,
  reviewDirectionPartialFixture,
  reviewDirectionStaleFixture,
} from './reviewDirectionStateFixtures';

/** Storybook 正常态组合组件参数。 */
interface ReviewDirectionStoryProps {
  /** 视觉验收时限制内容宽度。 */
  layout: 'desktop';
  /** 当前 Story 使用的方向展示模型。 */
  model: ReviewDirectionSectionDisplayModel;
  /** 需要直接展示对话框时预选的方向。 */
  initialDirectionId?: string;
  /** 对话框正常或版本冲突状态。 */
  dialogStatus?: 'ready' | 'version_conflict';
  /** 版本冲突 Story 的初始计划去向。 */
  initialSelection?: PlanDestinationSelection;
  /** 需要直接展示创建弹框时使用的完整草稿。 */
  initialDraft?: ReviewPlanCreationDraft;
}

const candidateCards: ReviewPlanCreationDraft['candidateCards'] = [
  {
    cardId: 'card-1',
    order: 1,
    questionTitle: '在高并发场景下如何保证缓存与数据库一致性？',
    reviewFocus: '补齐失败窗口、补偿机制和验证指标。',
    priority: 'high',
    totalScore: 58,
  },
  {
    cardId: 'card-2',
    order: 2,
    questionTitle: '消息消费失败时如何保证最终一致性？',
    reviewFocus: '说明幂等边界、重试策略和死信处理。',
    priority: 'high',
    totalScore: 64,
  },
  {
    cardId: 'card-3',
    order: 3,
    questionTitle: '如何定位一次线上接口延迟抖动？',
    reviewFocus: '先给诊断顺序，再补齐量化证据。',
    priority: 'medium',
    totalScore: 72,
  },
  {
    cardId: 'card-4',
    order: 4,
    questionTitle: '怎样评估一次架构改造是否值得？',
    reviewFocus: '用成本、收益与风险形成完整决策链。',
    priority: 'medium',
    totalScore: 76,
  },
];

const createStoryDraft = (
  /** 可选 AI 方向；缺失时模拟无方向手动创建。 */
  direction?: (typeof reviewDirectionReadyFixture.directions)[number]
): ReviewPlanCreationDraft => ({
  source: direction
    ? {
        kind: 'ai_direction',
        proposalId: direction.id,
        sessionId: 'session-story',
        reviewFingerprint: 'review-story',
      }
    : {
        kind: 'manual_session',
        sessionId: 'session-story',
        reviewFingerprint: 'review-story',
      },
  direction: direction
    ? {
        title: direction.title,
        reason: direction.reason,
        expectedOutcome: direction.expectedOutcome,
        focusDimensions: direction.focusDimensions,
        priority: direction.priority,
        provenance: 'ai',
      }
    : {
        title: '本轮重点复习',
        reason: 'AI 未生成可靠方向，按本轮低分和高优先级卡片整理。',
        expectedOutcome: '逐题补齐复习重点，并形成更完整稳定的回答。',
        focusDimensions: ['说服力', '完整度'],
        priority: 'high',
        provenance: 'deterministic',
      },
  candidateCards,
  selectedCardIds: candidateCards.slice(0, 3).map(card => card.cardId),
  destination: { kind: 'new_plan' },
  userOverrides: {},
});

/** 在纯视觉数据上演示选择方向和去向，不连接真实计划服务。 */
const ReviewDirectionStory = (
  /** Storybook 可调视觉参数。 */ {
    model,
    initialDirectionId,
    dialogStatus = 'ready',
    initialSelection,
    initialDraft,
  }: ReviewDirectionStoryProps
) => {
  const [activeModel, setActiveModel] = useState(model);
  const initialDirection = reviewDirectionReadyFixture.directions.find(
    direction => direction.id === initialDirectionId
  );
  const [draft, setDraft] = useState<ReviewPlanCreationDraft | undefined>(
    initialDraft ??
      (initialDirection ? createStoryDraft(initialDirection) : undefined)
  );
  const [activeDialogStatus, setActiveDialogStatus] = useState(dialogStatus);
  const selectedDirection = draft
    ? {
        id:
          draft.source.kind === 'ai_direction'
            ? draft.source.proposalId
            : 'manual-session',
        title: draft.direction.title,
        reason: draft.direction.reason,
        expectedOutcome: draft.direction.expectedOutcome,
        focusDimensions: draft.direction.focusDimensions,
        priority: draft.direction.priority,
        relatedCardCount: draft.selectedCardIds.length,
      }
    : undefined;

  const handleConfirm = (
    /** Story 仅关闭弹框，不真正创建或修改计划。 */ _selection: PlanDestinationSelection
  ) => setDraft(undefined);

  const showLoadingRecovery = () =>
    setActiveModel({
      ...reviewDirectionLoadingFixture,
      statusMessage: '恢复操作已触发；生产环境会重新发起串行方向请求。',
    });

  return (
    <div className="mx-auto max-w-6xl p-4">
      <ReviewDirectionSection
        model={activeModel}
        onCreateManualPlan={() => setDraft(createStoryDraft())}
        onRegenerate={showLoadingRecovery}
        onRequestCardPoolDirections={showLoadingRecovery}
        onSelectDirection={directionId => {
          const direction = reviewDirectionReadyFixture.directions.find(
            item => item.id === directionId
          );
          if (direction) setDraft(createStoryDraft(direction));
        }}
      />
      {selectedDirection ? (
        <PlanDestinationDialog
          direction={selectedDirection}
          draft={draft}
          existingPlans={reviewDirectionReadyFixture.existingPlans}
          initialSelection={initialSelection}
          isOpen
          onCardSelectionChange={(cardId, selected) =>
            setDraft(current => {
              if (!current) return current;
              const selectedIds = new Set(current.selectedCardIds);
              if (selected) selectedIds.add(cardId);
              else selectedIds.delete(cardId);
              return {
                ...current,
                selectedCardIds: current.candidateCards
                  .map(card => card.cardId)
                  .filter(candidateId => selectedIds.has(candidateId)),
              };
            })
          }
          onClose={() => setDraft(undefined)}
          onConfirm={handleConfirm}
          onRefreshPlans={() => setActiveDialogStatus('ready')}
          onUserOverridesChange={userOverrides =>
            setDraft(current =>
              current ? { ...current, userOverrides } : current
            )
          }
          status={activeDialogStatus}
          statusMessage={
            activeDialogStatus === 'version_conflict'
              ? '“后端面试冲刺”已产生新版本，请刷新后重新确认。'
              : undefined
          }
        />
      ) : null}
    </div>
  );
};

const meta = {
  title: 'Renderer/ReviewPlan/Directions/ReviewDirectionSection',
  component: ReviewDirectionStory,
  args: { layout: 'desktop', model: reviewDirectionReadyFixture },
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
} satisfies Meta<typeof ReviewDirectionStory>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 当前阶段唯一需要验收的正常态方向建议。 */
export const Ready: Story = {};

/** 方向建议生成中的稳定三列骨架。 */
export const Loading: Story = {
  args: { model: reviewDirectionLoadingFixture },
};

/** 弱模型仅返回部分有效方向。 */
export const Partial: Story = {
  args: { model: reviewDirectionPartialFixture },
};

/** 复盘输入变化后的旧方向保留态。 */
export const Stale: Story = {
  args: { model: reviewDirectionStaleFixture },
};

/** 当前会话无可靠方向时的跨卡池恢复入口。 */
export const Empty: Story = {
  args: { model: reviewDirectionEmptyFixture },
};

/** 方向建议请求失败但报告仍可用。 */
export const GenerationError: Story = {
  args: { model: reviewDirectionErrorFixture },
};

/** AI 未返回有效方向时，基于本轮有效卡片自行创建。 */
export const ManualCreation: Story = {
  args: {
    initialDraft: createStoryDraft(),
    model: reviewDirectionEmptyFixture,
  },
};

/** 本轮没有任何有效单卡复盘时禁止确认创建。 */
export const NoEligibleCards: Story = {
  args: {
    initialDraft: {
      ...createStoryDraft(),
      candidateCards: [],
      selectedCardIds: [],
    },
    model: reviewDirectionEmptyFixture,
  },
};

/** 完整计划生成失败后保留原草稿并允许再次确认。 */
export const PlanGenerationFailed: Story = {
  args: {
    initialDraft: createStoryDraft(reviewDirectionReadyFixture.directions[0]),
    model: {
      ...reviewDirectionReadyFixture,
      status: 'error',
      statusMessage: '完整计划生成失败，已保留卡片和训练设置。',
    },
  },
};

/** 加入已有计划期间检测到不可覆盖的新版本。 */
export const VersionConflict: Story = {
  args: {
    dialogStatus: 'version_conflict',
    initialDraft: createStoryDraft(reviewDirectionReadyFixture.directions[0]),
    initialSelection: { kind: 'existing_plan', planId: 'plan-backend' },
    model: reviewDirectionReadyFixture,
  },
};
