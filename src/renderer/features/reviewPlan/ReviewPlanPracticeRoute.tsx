import { createI18nTextProxy } from 'i18n/proxyText';
import { ArrowLeft } from 'lucide-react';
import type { ReviewPracticeSessionContainerProps } from './ReviewPracticeSession.container';
import { ReviewPracticeSessionContainer } from './ReviewPracticeSession.container';

const TEXT = createI18nTextProxy('reviewPlan', 'pageShell', {
  backToOverview: '返回复习总览',
});

type PracticeMode = NonNullable<
  ReviewPracticeSessionContainerProps['practiceMode']
>;
type InteractionMode = NonNullable<
  ReviewPracticeSessionContainerProps['interactionMode']
>;
type OnAdvance = NonNullable<ReviewPracticeSessionContainerProps['onAdvance']>;

/** 总览内嵌的专注复习路由，负责会话壳与稳定队列参数的透传。 */
export interface ReviewPlanPracticeRouteProps {
  /** 当前卡片在计划版本中的基线分数。 */
  baselineScore?: number;
  /** 当前复习卡片。 */
  cardId: string;
  /** 当前卡片所属的复习模式。 */
  currentPracticeMode: PracticeMode;
  /** 当前卡片在冻结队列中的位置。 */
  currentQueueIndex: number;
  /** 专注作答或只读详情。 */
  interactionMode: InteractionMode;
  /** 完成当前卡片后的稳定队列推进。 */
  onAdvance: OnAdvance;
  /** 返回总览并清理练习地址参数。 */
  onBackToOverview: () => void;
  /** 当前计划。 */
  planId: string;
  /** 当前不可变计划版本。 */
  planVersionId: string;
  /** 本轮冻结的卡片顺序。 */
  queueCardIds: string[];
  /** 当前阶段是否要求 AI 单卡复盘。 */
  requiresAiReviewForStage?: boolean;
}

export const ReviewPlanPracticeRoute = ({
  baselineScore,
  cardId,
  currentPracticeMode,
  currentQueueIndex,
  interactionMode,
  onAdvance,
  onBackToOverview,
  planId,
  planVersionId,
  queueCardIds,
  requiresAiReviewForStage = false,
}: ReviewPlanPracticeRouteProps) => (
  <div
    className="mx-auto w-full max-w-[96rem] px-2 sm:px-4"
    data-review-practice-safe-area
  >
    <div className="mb-2 flex justify-end">
      <button
        className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2.5 py-1.5 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-primary)] hover:bg-[var(--ui-neutral-hover)]"
        onClick={onBackToOverview}
        type="button"
      >
        <ArrowLeft aria-hidden="true" className="h-3 w-3" />
        {TEXT.backToOverview}
      </button>
    </div>
    <ReviewPracticeSessionContainer
      baselineScore={baselineScore}
      cardId={cardId}
      interactionMode={interactionMode}
      onAdvance={onAdvance}
      planId={planId}
      planVersionId={planVersionId}
      practiceMode={currentPracticeMode}
      queueCardIds={queueCardIds}
      currentQueueIndex={currentQueueIndex}
      requiresAiReviewForStage={requiresAiReviewForStage}
      showSessionHeader={false}
    />
  </div>
);
