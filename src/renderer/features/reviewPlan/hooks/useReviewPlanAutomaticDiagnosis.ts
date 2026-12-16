// 计划总览自动诊断生命周期；容器只提供事实和状态写入端口。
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
export type {
  ReviewPlanDiagnosisArtifactView,
  ReviewPlanDiagnosisController,
} from './useReviewPlanDiagnosisController';

/** 自动诊断 Hook 的事实和状态端口。 */
export interface UseReviewPlanAutomaticDiagnosisInput {
  /** 当前选中的不可变计划版本。 */
  selected?: ReviewPlanVersionBundle;
  /** 当前确定性评估及其 AI 生命周期。 */
  selectedEvaluation?: ReviewPlanEvaluation;
  /** 诊断控制器，不在容器中直接调用 AI。 */
  diagnosisController: ReviewPlanDiagnosisController;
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
  /** 页面卡片索引，用于构建不含额外请求的快照。 */
  practiceCards: ReadonlyMap<string, ReviewPracticeCard>;
  /** 写入评估生命周期状态。 */
  setEvaluations: React.Dispatch<
    React.SetStateAction<Map<string, ReviewPlanEvaluation>>
  >;
  /** 写入诊断产物展示状态。 */
  setDiagnosisArtifacts: React.Dispatch<
    React.SetStateAction<Map<string, ReviewPlanDiagnosisArtifactView>>
  >;
}

/** 将计划级自动诊断的触发、恢复、失败和解锁重试集中到 Hook。 */
export const useReviewPlanAutomaticDiagnosis = ({
  selected,
  selectedEvaluation,
  diagnosisController,
  attempts,
  reviewsByAttemptId,
  cardsById,
  memoryStates,
  reviewLogs,
  queue,
  practiceCards,
  setEvaluations,
  setDiagnosisArtifacts,
}: UseReviewPlanAutomaticDiagnosisInput) => {
  const automaticRuns = React.useRef(new Set<string>());

  React.useEffect(() => {
    if (!selected || !selectedEvaluation) return;
    // 手动重试由页面动作独占执行，避免 pending 状态被自动 Hook 再派发一次。
    if (selectedEvaluation.triggerMode === 'manual') return;
    const hasRisk = selectedEvaluation.triggerReasons.some(
      trigger =>
        trigger.code !== 'progress_checkpoint' && trigger.tone !== 'stable'
    );
    const recoveringPending = selectedEvaluation.aiStatus === 'pending';
    const canStartAutomatically =
      selectedEvaluation.aiStatus === 'not_requested' || recoveringPending;
    if ((!hasRisk && !recoveringPending) || !canStartAutomatically) return;
    const runKey = `${selected.plan.id}:${selectedEvaluation.inputFingerprint}`;
    if (automaticRuns.current.has(runKey)) return;
    automaticRuns.current.add(runKey);
    if (selectedEvaluation.aiStatus === 'not_requested') {
      setEvaluations(current =>
        new Map(current).set(selected.plan.id, {
          ...selectedEvaluation,
          aiStatus: 'pending',
        })
      );
    }
    void diagnosisController
      .enhanceEvaluation({
        bundle: selected,
        evaluation: selectedEvaluation,
        latestEvaluation: selectedEvaluation,
        attempts,
        reviewsByAttemptId,
        cardsById,
        memoryStates,
        reviewLogs,
        queue,
        now: Date.now(),
      })
      .then(async evaluation => {
        const artifact = await diagnosisController.loadArtifact(
          evaluation.aiArtifactId
        );
        setEvaluations(current =>
          new Map(current).set(evaluation.planId, evaluation)
        );
        if (artifact)
          setDiagnosisArtifacts(current =>
            new Map(current).set(evaluation.planId, artifact)
          );
      })
      .catch(() => {
        setEvaluations(current =>
          new Map(current).set(selected.plan.id, {
            ...selectedEvaluation,
            aiStatus: 'failed',
            aiErrorCode: 'review_plan_diagnosis_persistence_failed',
          })
        );
      });
  }, [
    attempts,
    cardsById,
    diagnosisController,
    memoryStates,
    practiceCards,
    queue,
    reviewLogs,
    reviewsByAttemptId,
    selected,
    selectedEvaluation,
    setDiagnosisArtifacts,
    setEvaluations,
  ]);
};
