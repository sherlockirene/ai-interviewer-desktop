// 复盘计划业务应用服务，复用统一请求、解析、预算和 debug 链路。

import { createReviewPlanAdjustmentTaskSpec } from 'lib/ai/taskSpecs/reviewPlanAdjustmentTaskSpec';
import { createReviewPlanDiagnosisTaskSpec } from 'lib/ai/taskSpecs/reviewPlanDiagnosisTaskSpec';
import type { Logger } from 'lib/logger/Logger';
import type { InterviewCardSnapshot } from 'renderer/application/cards/InterviewCardSnapshot';
import type { ReplayAiRuntime } from 'renderer/application/domain/replay/core/ai/replayAiRuntime';
import type { AiTaskBusinessAdapter } from 'renderer/application/flows/ai/aiTaskBusinessAdapter';
import type { AiTaskBusinessResultHandler } from 'renderer/application/flows/ai/aiTaskDeliveryTypes';
import { createAiTaskRuntimeFactory } from 'renderer/application/runtime/factories/createAiTaskRuntime';
import { resolveReviewPlanDiagnosisRequiredFindings } from 'shared/review-plan/types';
import type {
  ReviewPlanAdjustmentResult,
  ReviewPlanAdjustmentTaskInput,
  ReviewPlanAiDiagnosisResult,
  ReviewPlanDiagnosisTaskInput,
} from 'shared/review-plan/types';

/** 复盘计划应用服务复用的运行时依赖。 */
export interface ReviewPlanApplicationServiceDeps {
  /** replay runtime 中已有的 AI facade、memory 和配置。 */
  runtime: ReplayAiRuntime;
  /** 窗口级安全日志记录器。 */
  logger: Logger;
  /** 当前卡片快照读取器，仅供统一编排器组装上下文。 */
  getCards: () => InterviewCardSnapshot[];
}

/** 执行一次计划级 AI 诊断所需的元数据和预算快照。 */
export interface ExecuteReviewPlanDiagnosisInput {
  /** 仅用于请求作用域的真实计划标识。 */
  planId: string;
  /** 实际发送给模型的预算化诊断快照。 */
  snapshot: ReviewPlanDiagnosisTaskInput;
}

/** 执行一次计划调整候选生成所需的完整诊断和当前计划快照。 */
export interface ExecuteReviewPlanAdjustmentInput {
  /** 仅用于请求作用域的真实计划标识。 */
  planId: string;
  /** 诊断产物状态；只有 ready 可进入调整链路。 */
  diagnosisStatus: ReviewPlanAiDiagnosisResult['status'];
  /** 已裁剪为短引用的计划调整输入。 */
  input: ReviewPlanAdjustmentTaskInput;
}

/** 收集快照实际存在、允许模型回引的短编号。 */
const collectEvidenceRefs = (
  /** 已通过预算选择的快照。 */ snapshot: ReviewPlanDiagnosisTaskInput
) => [
  ...new Set([
    ...snapshot.stages.map(stage => stage.stageRef),
    ...resolveReviewPlanDiagnosisRequiredFindings(snapshot).flatMap(
      finding => finding.evidenceRefs
    ),
    ...snapshot.evidenceCards.flatMap(card => [
      card.cardRef,
      card.stageRef,
      ...card.attempts.map(attempt => attempt.attemptRef),
    ]),
  ]),
];

export class ReviewPlanApplicationService {
  private readonly aiTaskRuntime: ReturnType<typeof createAiTaskRuntimeFactory>;
  private readonly aiTaskBusinessAdapter: AiTaskBusinessAdapter;

  constructor(private readonly deps: ReviewPlanApplicationServiceDeps) {
    this.aiTaskRuntime = createAiTaskRuntimeFactory({
      ...deps.runtime,
      logger: deps.logger,
      getCards: deps.getCards,
    });
    this.aiTaskBusinessAdapter = this.aiTaskRuntime.createBusinessAdapter();
  }

  /** 通过统一链路执行计划诊断，并写入不含系统 Prompt 正文的 debug。 */
  public async executeDiagnosis<THandled>(
    /** 真实计划作用域与预算化快照。 */ input: ExecuteReviewPlanDiagnosisInput,
    /** 中文：接收统一交付对象并负责诊断状态最终提交。 */
    handler: AiTaskBusinessResultHandler<ReviewPlanAiDiagnosisResult, THandled>
  ): Promise<THandled> {
    const spec = createReviewPlanDiagnosisTaskSpec({
      validEvidenceRefs: collectEvidenceRefs(input.snapshot),
      validTriggerCodes: resolveReviewPlanDiagnosisRequiredFindings(
        input.snapshot
      )
        .filter(finding => finding.evidenceRefs.length > 0)
        .map(finding => finding.code),
      triggerEvidenceRefs: Object.fromEntries(
        resolveReviewPlanDiagnosisRequiredFindings(input.snapshot).map(
          finding => [finding.code, finding.evidenceRefs]
        )
      ),
    });
    return this.aiTaskBusinessAdapter.executeWaitTask({
      spec,
      input,
      presentationTarget: 'plan',
      taskResourcePolicy: { latencyClass: 'background' },
      handler,
    });
  }

  /** 通过统一链路生成声明式调整候选，不直接修改任何计划业务数据。 */
  public async executeAdjustment<THandled>(
    /** 真实计划作用域、诊断状态与最小调整输入。 */
    input: ExecuteReviewPlanAdjustmentInput,
    /** 中文：接收统一交付对象并负责调整候选最终提交。 */
    handler: AiTaskBusinessResultHandler<ReviewPlanAdjustmentResult, THandled>
  ): Promise<THandled> {
    if (input.diagnosisStatus !== 'ready') {
      throw new Error('review_plan_diagnosis_incomplete');
    }
    const spec = createReviewPlanAdjustmentTaskSpec({
      validCardRefs: input.input.cards.map(card => card.cardRef),
      validStageRefs: input.input.stages.map(stage => stage.stageRef),
    });
    return this.aiTaskBusinessAdapter.executeWaitTask({
      spec,
      input: { planId: input.planId, input: input.input },
      presentationTarget: 'plan',
      taskResourcePolicy: { latencyClass: 'background' },
      handler,
    });
  }
}
