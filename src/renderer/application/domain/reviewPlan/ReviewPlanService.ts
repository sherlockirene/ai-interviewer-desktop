// 用户确认方向后创建或合并完整复习计划的应用服务。
import type { ReviewPlanGenerationTaskInput } from 'lib/ai/taskSpecs/reviewPlanTaskSpecs';
import type { AiTaskBusinessFailureReport } from 'renderer/application/flows/ai/aiTaskBusinessAdapter';
import type { AiTaskBusinessDelivery } from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import type { ReviewPlanFacade } from 'renderer/facade/domain/ReviewPlanFacade';
import type {
  ReviewPlanCreationDirection,
  ReviewPlanGenerationJob,
  ReviewPlanProposal,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { calculateReviewPlanCompleteness } from 'shared/review-plan/types';
import { ReviewPlanGenerationExecutor } from './ReviewPlanGenerationExecutor';
import {
  type ResolvedReviewPlanDirection,
  ReviewPlanGenerationLifecycle,
  type ReviewPlanRestartContext,
} from './ReviewPlanGenerationLifecycle';

/** 用户确认方向时提供的一张真实证据卡。 */
export interface ConfirmDirectionCardInput {
  /** 真实原子卡片标识。 */ cardId: string;
  /** 进入 AI 的题目短标题。 */ questionTitle: string;
  /** 已有单卡复盘得出的复习重点。 */ reviewFocus: string;
  /** 证据卡在本方向内的优先级。 */ priority: 'high' | 'medium' | 'low';
  /** 卡片进入当前计划版本时冻结的单卡评分基线。 */
  baselineScore?: number;
}

/** 用户确认方向并选择计划去向的命令。 */
export interface ConfirmReviewDirectionInput {
  /** 用户一次确认动作的稳定幂等标识。 */ requestId: string;
  /** 已持久化的 AI 复习方向提案；手动创建时缺失。 */
  directionProposalId?: string;
  /** 用户确认时冻结的方向语义；手动创建必须提供。 */
  direction?: ReviewPlanCreationDirection;
  /** 方向来源整轮复盘或卡池输入的稳定指纹。 */
  directionInputFingerprint?: string;
  /** 创建新计划或合并进指定已有计划。 */
  destination:
    | { /** 创建一份新计划。 */ kind: 'new_plan' }
    | {
        /** 合并进已有计划。 */ kind: 'existing_plan' /** 目标计划标识。 */;
        planId: string;
      };
  /** 已校验仍存在的真实证据卡。 */ cards: ConfirmDirectionCardInput[];
  /** 用户明确修改的可选目标与投入。 */
  userOverrides?: ReviewPlanGenerationTaskInput['userOverrides'];
  /** 只有非空时才进入 AI 的面试上下文。 */
  optionalContext?: ReviewPlanGenerationTaskInput['optionalContext'];
}

/** 完整计划服务依赖。 */
export interface ReviewPlanServiceDependencies {
  /** 跨进程计划真相源。 */ facade: ReviewPlanFacade;
  /** 复用统一 AI 请求、解析和调试链路的完整计划生成器。 */
  generateProposal: (
    /** 当前计划生成节点的 TaskSpec 输入。 */
    input: ReviewPlanGenerationTaskInput
  ) => Promise<AiTaskBusinessDelivery<ReviewPlanProposal>>;
  /** 中文：Delivery 尚未创建时，转交公共 AI 终态边界处理准备失败。 */
  reportFailure?: (
    /** 中文：当前计划生成请求和原始失败原因。 */
    input: AiTaskBusinessFailureReport
  ) => void;
  /** 取消当前计划对应的真实 AI 请求；任务终态落盘前调用。 */
  cancelGenerationAiRequest?: (planId: string) => boolean;
  /** 计划版本提交成功后准备首题语音，失败不影响计划。 */
  prepareQuestionSpeech?: (cardIds: readonly string[]) => Promise<void>;
  /** 可测试的当前时间。 */ now: () => number;
  /** 兼容组合层现有 ID 工厂；业务幂等 ID 不依赖随机值。 */
  createId?: (/** 标识用途前缀。 */ prefix: string) => string;
}

/** 已持久化且正在后台执行的完整计划生成句柄。 */
export interface ReviewPlanGenerationHandle {
  /** 用户确认后立即可导航的计划标识。 */ planId: string;
  /** 全局页面用于恢复状态的生成任务标识。 */ jobId: string;
  /** 后台生成最终结果；页面不应等待它才导航。 */
  completion: Promise<ReviewPlanVersionBundle | null>;
}

/** 执行用户确认后的独立完整计划请求。 */
export class ReviewPlanService {
  private readonly generationLifecycle: ReviewPlanGenerationLifecycle;
  private readonly generationExecutor: ReviewPlanGenerationExecutor;

  public constructor(
    /** 所有 IO 通过边界注入。 */ private readonly deps: ReviewPlanServiceDependencies
  ) {
    this.generationLifecycle = new ReviewPlanGenerationLifecycle({
      deps,
      resolveDirection: input => this.resolveDirection(input),
      canReuseExistingVersion: (existing, input, direction) =>
        this.canReuseExistingVersion(existing, input, direction),
      executeDirectionConfirmation: (
        input,
        job,
        expectedBaseBundle,
        restartContext
      ) =>
        this.executeDirectionConfirmation(
          input,
          job,
          expectedBaseBundle,
          restartContext
        ),
    });
    this.generationExecutor = new ReviewPlanGenerationExecutor({
      deps,
      generationLifecycle: this.generationLifecycle,
      resolveDirection: input => this.resolveDirection(input),
      canReuseExistingVersion: (existing, input, direction) =>
        this.canReuseExistingVersion(existing, input, direction),
    });
  }

  /** 先持久化任务并返回后台执行句柄，不等待 AI 完成。 */
  public async startDirectionConfirmation(
    /** 已通过界面确认的方向、去向和证据卡。 */ input: ConfirmReviewDirectionInput
  ): Promise<ReviewPlanGenerationHandle> {
    return this.generationLifecycle.startDirectionConfirmation(input);
  }

  /** 兼容需要等待最终结果的既有调用方。 */
  public async confirmDirection(
    /** 已通过界面确认的方向、去向和证据卡。 */ input: ConfirmReviewDirectionInput
  ): Promise<ReviewPlanVersionBundle | null> {
    return (await this.startDirectionConfirmation(input)).completion;
  }

  /** 取消仍在执行的生成任务，并保留可重试的冻结输入。 */
  public async cancelGenerationJob(
    /** 要终止的持久化生成任务标识。 */ jobId: string
  ): Promise<ReviewPlanGenerationJob> {
    return this.generationLifecycle.cancelGenerationJob(jobId);
  }

  /** 恢复应用关闭前已经持久化的生成任务。 */
  public async resumePendingGenerationJobs(): Promise<
    ReviewPlanGenerationHandle[]
  > {
    return this.generationLifecycle.resumePendingGenerationJobs();
  }

  /** 从持久化任务恢复一个生成句柄。 */
  public async resumeGenerationJob(
    /** 待恢复的生成任务标识。 */ jobId: string
  ): Promise<ReviewPlanGenerationHandle> {
    return this.generationLifecycle.resumeGenerationJob(jobId);
  }

  /** 复用失败任务保存的输入，在原计划上重新生成。 */
  public retryGenerationJob(
    /** 待重试的持久化生成任务标识。 */ jobId: string
  ): Promise<ReviewPlanGenerationHandle> {
    return this.generationLifecycle.retryGenerationJob(jobId);
  }

  /** 使用任务冻结输入重新生成；已有可用版本保持激活。 */
  public regenerateGenerationJob(
    /** 待重新生成的持久化任务标识。 */ jobId: string
  ): Promise<ReviewPlanGenerationHandle> {
    return this.generationLifecycle.regenerateGenerationJob(jobId);
  }

  private executeDirectionConfirmation(
    /** 已持久化的确认命令。 */ input: ConfirmReviewDirectionInput,
    /** 跟随执行过程更新的持久化生成任务。 */ initialJob: ReviewPlanGenerationJob,
    /** 重生成启动时捕获的 active bundle；恢复任务时留空并重新读取。 */
    expectedBaseBundle?: ReviewPlanVersionBundle | null,
    /** 重试时从旧任务带入、但不写入 queued Job 的候选修复上下文。 */
    restartContext?: ReviewPlanRestartContext
  ): Promise<ReviewPlanVersionBundle | null> {
    return this.generationExecutor.execute(
      input,
      initialJob,
      expectedBaseBundle,
      restartContext
    );
  }

  /** 只有输入一致且旧产物仍满足当前契约时，才允许幂等返回现有版本。 */
  private async canReuseExistingVersion(
    /** 与本次稳定版本标识相同的已提交计划。 */ existing: ReviewPlanVersionBundle,
    /** 本次用户确认时冻结的完整输入。 */ input: ConfirmReviewDirectionInput,
    /** 已解析并冻结的方向及来源指纹。 */ direction: ResolvedReviewPlanDirection
  ): Promise<boolean> {
    const expectedCardIds = [
      ...new Set([
        ...existing.cards.map(card => card.cardId),
        ...(input.destination.kind === 'existing_plan'
          ? input.cards.map(card => card.cardId)
          : []),
      ]),
    ].sort();
    const existingCardIds = existing.cards.map(card => card.cardId).sort();
    if (expectedCardIds.join(',') !== existingCardIds.join(',')) return false;
    if (existing.version.directionProposalId !== direction.proposalId)
      return false;
    if (
      input.userOverrides?.goal &&
      existing.version.goal !== input.userOverrides.goal
    )
      return false;
    if (
      input.userOverrides?.durationDays &&
      existing.version.durationDays !== input.userOverrides.durationDays
    )
      return false;
    if (
      input.userOverrides?.intensity &&
      existing.version.intensity !== input.userOverrides.intensity
    )
      return false;
    const artifact = existing.version.proposalArtifactId
      ? await this.deps.facade.getArtifact(existing.version.proposalArtifactId)
      : null;
    if (!artifact || artifact.inputFingerprint !== direction.inputFingerprint)
      return false;
    const completenessMode = existing.stages.some(stage => stage.policy)
      ? 'stage_policy'
      : 'legacy';
    return !calculateReviewPlanCompleteness(
      artifact.payload,
      input.cards.map((_, index) => `Q${index + 1}`),
      { mode: completenessMode }
    ).hasCriticalMissing;
  }

  /** 优先使用已冻结快照；仅为旧 AI 调用回读一次方向提案。 */
  private async resolveDirection(
    /** 用户确认命令或持久化任务恢复出的输入。 */ input: ConfirmReviewDirectionInput
  ): Promise<ResolvedReviewPlanDirection> {
    if (input.direction && input.directionInputFingerprint) {
      return {
        proposalId: input.directionProposalId,
        direction: input.direction,
        inputFingerprint: input.directionInputFingerprint,
      };
    }
    if (!input.directionProposalId) {
      throw new Error('review_direction_snapshot_missing');
    }
    const proposal = await this.deps.facade.getStudyDirectionProposal(
      input.directionProposalId
    );
    if (!proposal) throw new Error('review_direction_not_found');
    return {
      proposalId: proposal.id,
      direction: {
        title: proposal.suggestion.title,
        reason: proposal.suggestion.reason,
        expectedOutcome: proposal.suggestion.expectedOutcome,
        focusDimensions: proposal.suggestion.focusDimensions,
        priority: proposal.suggestion.priority,
        provenance: 'ai',
      },
      inputFingerprint: proposal.inputFingerprint,
    };
  }
}
