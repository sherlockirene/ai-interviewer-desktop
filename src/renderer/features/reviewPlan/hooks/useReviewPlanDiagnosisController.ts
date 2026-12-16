// 复习总览的计划 AI 诊断控制器；容器不直接处理 AI、预算或 Graph 状态。
import * as React from 'react';
import type { CardReviewMetadata } from 'renderer/application/domain/replay/review/types';
import type { ReviewPlanAiDiagnosisService } from 'renderer/application/domain/reviewPlan/ReviewPlanAiDiagnosisService';
import { buildReviewPlanDiagnosisSnapshot } from 'renderer/application/domain/reviewPlan/ReviewPlanDiagnosisSnapshotBuilder';
import type { ReviewPlanDiagnosisReferenceMap } from 'renderer/application/domain/reviewPlan/ReviewPlanDiagnosisSnapshotBuilder';
import { ReviewPlanEvaluationGraph } from 'renderer/application/domain/reviewPlan/graph/ReviewPlanEvaluationGraph';
import { resolveAiTaskExecutionPolicyFromSettings } from 'renderer/application/flows/ai/resolveAiTaskExecutionPolicyFromSettings';
import { getReviewPlanRuntime } from 'renderer/application/runtime/bootstrap/reviewPlanRuntime';
import type { ReviewPlanFacade } from 'renderer/facade/domain/ReviewPlanFacade';
import type {
  CardMemoryState,
  CardReviewLog,
  DailyQueueSnapshot,
  PracticeAttempt,
  ReviewPlanAiDiagnosisResult,
  ReviewPlanArtifact,
  ReviewPlanDiagnosisTaskInput,
  ReviewPlanEvaluation,
  ReviewPlanGraphState,
  ReviewPlanVersionBundle,
  ReviewPracticeCard,
} from 'shared/review-plan/types';

/** UI 可消费的已持久化计划诊断产物。 */
export interface ReviewPlanDiagnosisArtifactView {
  /** 公共解析器恢复的 AI 结果。 */
  result: ReviewPlanAiDiagnosisResult;
  /** 当次请求实际保留的输入覆盖。 */
  inputCompleteness?: ReviewPlanDiagnosisTaskInput['inputCompleteness'];
  /** 诊断证据短引用到真实业务 ID 的本地映射。 */
  referenceMap?: ReviewPlanDiagnosisReferenceMap;
}

/** 计划诊断控制器的稳定 ViewModel 端口。 */
export interface ReviewPlanDiagnosisController {
  /** 构建快照并执行或恢复一次诊断。 */
  enhanceEvaluation: (
    input: EnhanceReviewPlanEvaluationInput
  ) => Promise<ReviewPlanEvaluation>;
  /** 读取已持久化的诊断产物。 */
  loadArtifact: (
    artifactId?: string
  ) => Promise<ReviewPlanDiagnosisArtifactView | null>;
}

/** 控制器执行一次诊断所需的现有业务事实。 */
export interface EnhanceReviewPlanEvaluationInput {
  /** 当前不可变计划版本。 */
  bundle: ReviewPlanVersionBundle;
  /** 当前确定性评估。 */
  evaluation: ReviewPlanEvaluation;
  /** 调用前最近的持久化评估。 */
  latestEvaluation: ReviewPlanEvaluation | null;
  /** 当前版本内可筛选的练习事实。 */
  attempts: PracticeAttempt[];
  /** 已有单卡 AI 复盘。 */
  reviewsByAttemptId: Readonly<Record<string, CardReviewMetadata>>;
  /** 当前版本卡片正文的本地索引。 */
  cardsById: Readonly<Record<string, ReviewPracticeCard>>;
  /** 当前卡片记忆状态。 */
  memoryStates: CardMemoryState[];
  /** 当前卡片不可变 FSRS 状态迁移日志。 */
  reviewLogs?: CardReviewLog[];
  /** 最近确定性今日队列。 */
  queue?: DailyQueueSnapshot;
  /** 同一轮装配统一使用的当前时间。 */
  now: number;
}

/** 可测试控制器的基础设施依赖。 */
export interface ReviewPlanDiagnosisControllerDependencies {
  /** SQLite 真相源的 Renderer 边界。 */
  facade: ReviewPlanFacade;
  /** 计划诊断应用服务。 */
  diagnosisService: Pick<ReviewPlanAiDiagnosisService, 'diagnose'>;
  /** 预算化快照构建器。 */
  buildSnapshot: typeof buildReviewPlanDiagnosisSnapshot;
  /** 从当前 Provider、模型和任务策略解析输入预算。 */
  resolveInputBudgetTokens: () => number;
  /** checkpoint 使用的统一当前时间。 */
  now: () => number;
}

/** 判断未知产物正文是否为诊断结果。 */
const isDiagnosisResult = (
  /** SQLite 中恢复的未知正文。 */ value: unknown
): value is ReviewPlanAiDiagnosisResult =>
  Boolean(
    value &&
      typeof value === 'object' &&
      ['ready', 'partial', 'failed'].includes(
        String((value as { status?: unknown }).status)
      )
  );

/** 从新旧 artifact 包装格式恢复诊断结果。 */
const readDiagnosisResult = (
  /** 已持久化的未知产物。 */ artifact: ReviewPlanArtifact | null
): ReviewPlanAiDiagnosisResult | null => {
  if (!artifact || artifact.kind !== 'plan_diagnosis') return null;
  if (isDiagnosisResult(artifact.payload)) return artifact.payload;
  const payload = artifact.payload as { result?: unknown };
  return isDiagnosisResult(payload.result) ? payload.result : null;
};

/** 创建不依赖 React 生命周期的诊断控制器，便于完整自动化测试。 */
export const createReviewPlanDiagnosisController = (
  /** IO、预算与快照依赖。 */ deps: ReviewPlanDiagnosisControllerDependencies
) => ({
  /** 构建预算输入并通过 evaluate Graph 执行或恢复诊断。 */
  enhanceEvaluation: async (
    /** 当前计划全部必要事实。 */ input: EnhanceReviewPlanEvaluationInput
  ): Promise<ReviewPlanEvaluation> => {
    const built = deps.buildSnapshot({
      bundle: input.bundle,
      evaluation: input.evaluation,
      attempts: input.attempts,
      reviewsByAttemptId: input.reviewsByAttemptId,
      cardsById: input.cardsById,
      memoryStates: input.memoryStates,
      reviewLogs: input.reviewLogs,
      queue: input.queue,
      now: input.now,
      inputBudgetTokens: deps.resolveInputBudgetTokens(),
    });
    if (built.status === 'budget_insufficient') {
      return deps.facade.saveEvaluation({
        ...input.evaluation,
        aiStatus: 'failed',
        aiErrorCode: built.errorCode,
      });
    }
    const threadId = `review-plan:evaluate:${input.evaluation.planId}:${input.evaluation.inputFingerprint}`;
    const checkpoint = await deps.facade.getGraphCheckpoint(threadId);
    let enhanced = input.evaluation;
    // 中文：诊断服务已完成结果交付后，即使 Graph 收尾 checkpoint 失败，也不能覆盖该结果。
    let terminalDiagnosisResult: ReviewPlanEvaluation | undefined;
    const graph = new ReviewPlanEvaluationGraph({
      diagnose: async () => {
        const diagnosed = await deps.diagnosisService.diagnose({
          evaluation: input.evaluation,
          latestEvaluation: input.latestEvaluation,
          snapshot: built.snapshot,
          referenceMap: built.referenceMap,
        });
        enhanced = diagnosed;
        if (
          diagnosed.aiArtifactId ||
          diagnosed.aiStatus === 'ready' ||
          diagnosed.aiStatus === 'partial' ||
          diagnosed.aiStatus === 'failed'
        ) {
          terminalDiagnosisResult = diagnosed;
        }
        return {
          aiArtifactId: enhanced.aiArtifactId,
          errorCode: enhanced.aiErrorCode,
        };
      },
      saveCheckpoint: async state => {
        await deps.facade.saveGraphCheckpoint({
          threadId,
          graphSchemaVersion: state.graphSchemaVersion,
          state,
          updatedAt: deps.now(),
        });
      },
    });
    const canResumeCheckpoint =
      input.evaluation.triggerMode !== 'manual' &&
      checkpoint?.graphSchemaVersion === 1 &&
      checkpoint.state.operation === 'evaluate' &&
      checkpoint.state.planId === input.evaluation.planId &&
      checkpoint.state.baseVersionId === input.evaluation.planVersionId &&
      checkpoint.state.evaluationId === input.evaluation.id &&
      checkpoint.state.inputFingerprint === input.evaluation.inputFingerprint;
    const initialState = canResumeCheckpoint
      ? checkpoint.state
      : {
          planId: input.evaluation.planId,
          baseVersionId: input.evaluation.planVersionId,
          operation: 'evaluate' as const,
          evaluationId: input.evaluation.id,
          inputFingerprint: input.evaluation.inputFingerprint,
          retryCount: 0,
          graphSchemaVersion: 1,
        };
    let graphResult: ReviewPlanGraphState;
    try {
      graphResult = await graph.run(initialState);
    } catch {
      if (terminalDiagnosisResult) {
        return terminalDiagnosisResult;
      }
      return deps.facade.saveEvaluation({
        ...input.evaluation,
        aiStatus: 'failed',
        aiErrorCode: 'review_plan_diagnosis_persistence_failed',
      });
    }
    if (
      graphResult.aiArtifactId &&
      graphResult.aiArtifactId !== enhanced.aiArtifactId
    ) {
      const artifact = await deps.facade.getArtifact(graphResult.aiArtifactId);
      const result = readDiagnosisResult(artifact);
      if (result) {
        enhanced = {
          ...enhanced,
          aiArtifactId: graphResult.aiArtifactId,
          aiStatus: result.status,
          aiErrorCode: result.errorCode,
        };
      }
    }
    if (
      !graphResult.aiArtifactId &&
      graphResult.validationStatus === 'blocked'
    ) {
      if (terminalDiagnosisResult) {
        return terminalDiagnosisResult;
      }
      return deps.facade.saveEvaluation({
        ...input.evaluation,
        aiStatus: 'failed',
        aiArtifactId: undefined,
        aiErrorCode: graphResult.errorCode ?? 'review_plan_diagnosis_failed',
      });
    }
    return enhanced;
  },

  /** 按评估关联读取 AI 产物，兼容早期直接保存 result 的记录。 */
  loadArtifact: async (
    /** 评估保存的 AI 产物标识。 */ artifactId?: string
  ): Promise<ReviewPlanDiagnosisArtifactView | null> => {
    if (!artifactId) return null;
    const artifact = await deps.facade.getArtifact(artifactId);
    const result = readDiagnosisResult(artifact);
    if (!artifact || !result) return null;
    if (isDiagnosisResult(artifact.payload)) return { result };
    const payload = artifact.payload as {
      result?: unknown;
      inputCompleteness?: ReviewPlanDiagnosisTaskInput['inputCompleteness'];
      referenceMap?: ReviewPlanDiagnosisReferenceMap;
    };
    return isDiagnosisResult(payload?.result)
      ? {
          result,
          ...(payload.inputCompleteness
            ? { inputCompleteness: payload.inputCompleteness }
            : {}),
          ...(payload.referenceMap
            ? { referenceMap: payload.referenceMap }
            : {}),
        }
      : null;
  },
});

/** 在复习总览容器中复用稳定的计划诊断控制器实例。 */
export const useReviewPlanDiagnosisController = (
  /** 当前窗口的计划 Facade。 */ facade: ReviewPlanFacade
) =>
  React.useMemo(() => {
    const runtime = getReviewPlanRuntime();
    return createReviewPlanDiagnosisController({
      facade,
      diagnosisService: runtime.createAiDiagnosisService(),
      buildSnapshot: buildReviewPlanDiagnosisSnapshot,
      resolveInputBudgetTokens: () =>
        resolveAiTaskExecutionPolicyFromSettings({
          taskType: 'review-plan-diagnosis',
          taskResourcePolicy: { latencyClass: 'background' },
        }).resourcePolicy.inputBudgetTokens ?? Number.MAX_SAFE_INTEGER,
      now: () => Date.now(),
    });
  }, [facade]);
