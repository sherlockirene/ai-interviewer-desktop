// 计划总览手动诊断生命周期；负责一次用户明确触发的 AI 请求和状态收敛。
import * as React from 'react';
import type { CardReviewMetadata } from 'renderer/application/domain/replay/review/types';
import type {
  CardMemoryState,
  CardReviewLog,
  DailyQueueSnapshot,
  PracticeAttempt,
  ReviewPlanEvaluation,
  ReviewPlanVersionBundle,
  ReviewPracticeCard,
} from 'shared/review-plan/types';
import type {
  ReviewPlanDiagnosisArtifactView,
  ReviewPlanDiagnosisController,
} from './useReviewPlanDiagnosisController';

/** 手动诊断 Hook 复用的控制器端口。 */
export type ReviewPlanManualDiagnosisController = ReviewPlanDiagnosisController;

/** 手动诊断生命周期所需的事实和状态写入端口。 */
export interface UseReviewPlanManualDiagnosisInput {
  /** 当前选中的不可变计划版本。 */
  selected?: ReviewPlanVersionBundle;
  /** 当前确定性评估及其 AI 状态。 */
  selectedEvaluation?: ReviewPlanEvaluation;
  /** 统一诊断控制器。 */
  diagnosisController: ReviewPlanManualDiagnosisController;
  /** 当前版本内的练习事实。 */
  attempts: PracticeAttempt[];
  /** 已持久化的单卡复盘。 */
  reviewsByAttemptId: Readonly<Record<string, CardReviewMetadata>>;
  /** 当前计划卡片索引。 */
  cardsById: Readonly<Record<string, ReviewPracticeCard>>;
  /** 当前卡片记忆状态。 */
  memoryStates: CardMemoryState[];
  /** 当前卡片 FSRS 迁移日志。 */
  reviewLogs: CardReviewLog[];
  /** 当前确定性今日队列。 */
  queue?: DailyQueueSnapshot;
  /** 写入评估生命周期状态。 */
  setEvaluations: React.Dispatch<
    React.SetStateAction<Map<string, ReviewPlanEvaluation>>
  >;
  /** 写入诊断产物展示状态。 */
  setDiagnosisArtifacts: React.Dispatch<
    React.SetStateAction<Map<string, ReviewPlanDiagnosisArtifactView>>
  >;
}

/** 创建一次明确由用户触发的手动诊断动作。 */
export const useReviewPlanManualDiagnosis = ({
  selected,
  selectedEvaluation,
  diagnosisController,
  attempts,
  reviewsByAttemptId,
  cardsById,
  memoryStates,
  reviewLogs,
  queue,
  setEvaluations,
  setDiagnosisArtifacts,
}: UseReviewPlanManualDiagnosisInput) => {
  const inFlightPlanId = React.useRef<string | undefined>(undefined);

  return React.useCallback(async () => {
    if (!selected || !selectedEvaluation) return;
    const planId = selected.plan.id;
    // 同一计划的请求未结束前忽略重复点击；切换计划仍可独立触发诊断。
    if (inFlightPlanId.current === planId) return;
    inFlightPlanId.current = planId;
    const manualEvaluation: ReviewPlanEvaluation = {
      ...selectedEvaluation,
      triggerMode: 'manual',
      aiStatus: 'pending',
      aiErrorCode: undefined,
    };
    setEvaluations(current =>
      new Map(current).set(planId, manualEvaluation)
    );
    setDiagnosisArtifacts(current => {
      const next = new Map(current);
      next.delete(planId);
      return next;
    });
    try {
      const enhanced = await diagnosisController.enhanceEvaluation({
        bundle: selected,
        evaluation: manualEvaluation,
        latestEvaluation: selectedEvaluation,
        attempts,
        reviewsByAttemptId,
        cardsById,
        memoryStates,
        reviewLogs,
        queue,
        now: Date.now(),
      });
      const artifact = await diagnosisController.loadArtifact(
        enhanced.aiArtifactId
      );
      setEvaluations(current =>
        new Map(current).set(planId, enhanced)
      );
      if (artifact)
        setDiagnosisArtifacts(current =>
          new Map(current).set(planId, artifact)
        );
    } catch {
      setEvaluations(current =>
        new Map(current).set(planId, {
          ...manualEvaluation,
          aiStatus: 'failed',
          aiErrorCode: 'review_plan_diagnosis_persistence_failed',
        })
      );
    } finally {
      if (inFlightPlanId.current === planId) inFlightPlanId.current = undefined;
    }
  }, [
    attempts,
    cardsById,
    diagnosisController,
    memoryStates,
    queue,
    reviewLogs,
    reviewsByAttemptId,
    selected,
    selectedEvaluation,
    setDiagnosisArtifacts,
    setEvaluations,
  ]);
};
