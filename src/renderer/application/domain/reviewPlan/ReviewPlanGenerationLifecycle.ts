import type {
  ReviewPlanGenerationJob,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import {
  createConfirmationInputSignature,
  isReviewPlanGenerationInProgress,
  stableId,
  toReviewPlanGenerationConfirmationInput,
} from './ReviewPlanGenerationJobPolicy';
export {
  stableId,
  type ResolvedReviewPlanDirection,
  type ReviewPlanRestartContext,
} from './ReviewPlanGenerationJobPolicy';
import type {
  ResolvedReviewPlanDirection,
  ReviewPlanRestartContext,
} from './ReviewPlanGenerationJobPolicy';
import { ReviewPlanGenerationRestartCoordinator } from './ReviewPlanGenerationRestart';
import type {
  ConfirmReviewDirectionInput,
  ReviewPlanGenerationHandle,
  ReviewPlanServiceDependencies,
} from './ReviewPlanService';

interface ReviewPlanGenerationLifecycleOptions {
  /** 所有 IO 通过边界注入。 */
  deps: ReviewPlanServiceDependencies;
  /** 从输入恢复并冻结方向快照。 */
  resolveDirection: (
    input: ConfirmReviewDirectionInput
  ) => Promise<ResolvedReviewPlanDirection>;
  /** 判断相同版本请求能否安全复用旧版本。 */
  canReuseExistingVersion: (
    existing: ReviewPlanVersionBundle,
    input: ConfirmReviewDirectionInput,
    direction: ResolvedReviewPlanDirection
  ) => Promise<boolean>;
  /** 执行一轮已经持久化的生成任务。 */
  executeDirectionConfirmation: (
    input: ConfirmReviewDirectionInput,
    initialJob: ReviewPlanGenerationJob,
    expectedBaseBundle?: ReviewPlanVersionBundle | null,
    restartContext?: ReviewPlanRestartContext
  ) => Promise<ReviewPlanVersionBundle | null>;
}

/** 管理生成任务的持久化生命周期、取消闸门和进程内并发去重。 */
export class ReviewPlanGenerationLifecycle {
  private readonly inFlightGenerations = new Map<
    string,
    Promise<ReviewPlanVersionBundle | null>
  >();
  private readonly restartCoordinator: ReviewPlanGenerationRestartCoordinator;
  /** 当前进程内的取消闸门，避免迟到的异步结果再次推进已终止任务。 */
  private readonly cancelledGenerationJobs = new Set<string>();
  /** 每次重试/重新确认递增，令上一轮迟到结果即使看到 queued 也不能写回。 */
  private readonly generationTokens = new Map<string, number>();

  public constructor(
    /** 生命周期所需的边界与执行回调。 */
    private readonly options: ReviewPlanGenerationLifecycleOptions
  ) {
    this.restartCoordinator = new ReviewPlanGenerationRestartCoordinator({
      deps: options.deps,
      executeDirectionConfirmation: options.executeDirectionConfirmation,
      trackGeneration: (jobId, completion) =>
        this.trackGeneration(jobId, completion),
    });
  }

  /** 为一轮新的执行建立令牌；旧执行即使恢复也只能观察到失效令牌。 */
  public beginGeneration(jobId: string): number {
    const token = (this.generationTokens.get(jobId) ?? 0) + 1;
    this.generationTokens.set(jobId, token);
    this.cancelledGenerationJobs.delete(jobId);
    return token;
  }

  /** 使当前执行令牌失效，并在持久化落盘前立刻阻止后续阶段。 */
  public invalidateGeneration(jobId: string): void {
    this.generationTokens.set(
      jobId,
      (this.generationTokens.get(jobId) ?? 0) + 1
    );
    this.cancelledGenerationJobs.add(jobId);
  }

  /** 判断执行令牌是否仍然有效。 */
  public isGenerationActive(jobId: string, token: number): boolean {
    return (
      this.generationTokens.get(jobId) === token &&
      !this.cancelledGenerationJobs.has(jobId)
    );
  }

  /** 先持久化任务并返回后台执行句柄，不等待 AI 完成。 */
  public async startDirectionConfirmation(
    /** 已通过界面确认的方向、去向和证据卡。 */
    input: ConfirmReviewDirectionInput
  ): Promise<ReviewPlanGenerationHandle> {
    const resolvedDirection = await this.options.resolveDirection(input);
    const confirmedInput: ConfirmReviewDirectionInput = {
      ...input,
      directionProposalId: resolvedDirection.proposalId,
      direction: resolvedDirection.direction,
      directionInputFingerprint: resolvedDirection.inputFingerprint,
    };
    const planId =
      input.destination.kind === 'existing_plan'
        ? input.destination.planId
        : stableId('review-plan', input.requestId);
    const jobId = stableId('review-plan-job', input.requestId);
    const previousJob = await this.options.deps.facade.getGenerationJob(jobId);
    if (
      previousJob &&
      createConfirmationInputSignature(previousJob) !==
        createConfirmationInputSignature(confirmedInput)
    ) {
      return {
        planId,
        jobId,
        completion: Promise.reject(
          new Error('review_plan_idempotency_conflict')
        ),
      };
    }
    if (previousJob?.status === 'succeeded') {
      const existing =
        await this.options.deps.facade.getCurrentPlanBundle(planId);
      const reusable = existing
        ? await this.options.canReuseExistingVersion(
            existing,
            confirmedInput,
            resolvedDirection
          )
        : false;
      return {
        planId,
        jobId,
        completion: reusable
          ? Promise.resolve(existing)
          : Promise.reject(new Error('review_plan_idempotency_conflict')),
      };
    }
    const inFlight = this.inFlightGenerations.get(jobId);
    if (inFlight) return { planId, jobId, completion: inFlight };
    if (previousJob && isReviewPlanGenerationInProgress(previousJob.status)) {
      return {
        planId,
        jobId,
        completion: Promise.reject(
          new Error('review_plan_generation_in_progress')
        ),
      };
    }
    const now = this.options.deps.now();
    if (input.destination.kind === 'new_plan') {
      await this.options.deps.facade.createPlan({
        id: planId,
        status: 'generating',
        graphSchemaVersion: 1,
        createdAt: now,
        updatedAt: now,
      });
      await this.options.deps.facade.updatePlanStatus(
        planId,
        'generating',
        now
      );
    } else if (!(await this.options.deps.facade.getCurrentPlanBundle(planId))) {
      throw new Error('review_plan_destination_not_found');
    }
    const job: ReviewPlanGenerationJob = {
      id: jobId,
      requestId: input.requestId,
      planId,
      directionProposalId: resolvedDirection.proposalId,
      direction: resolvedDirection.direction,
      directionInputFingerprint: resolvedDirection.inputFingerprint,
      destination: input.destination,
      cards: input.cards,
      userOverrides: input.userOverrides,
      optionalContext: input.optionalContext,
      status: 'queued',
      attempt: 0,
      missingLabels: [],
      createdAt: now,
      updatedAt: now,
    };
    await this.options.deps.facade.saveGenerationJob(job);
    return {
      planId,
      jobId: job.id,
      completion: this.trackGeneration(
        job.id,
        this.options.executeDirectionConfirmation(confirmedInput, job)
      ),
    };
  }

  /** 取消仍在执行的生成任务，并把新计划收敛到可重试终态。 */
  public async cancelGenerationJob(
    /** 要终止的持久化生成任务标识。 */
    jobId: string
  ): Promise<ReviewPlanGenerationJob> {
    const current = await this.options.deps.facade.getGenerationJob(jobId);
    if (!current) throw new Error('review_plan_generation_job_not_found');
    if (current.status === 'cancelled') {
      this.cancelledGenerationJobs.add(jobId);
      return current;
    }
    if (!isReviewPlanGenerationInProgress(current.status)) {
      throw new Error('review_plan_generation_job_not_cancellable');
    }
    this.invalidateGeneration(jobId);
    try {
      this.options.deps.cancelGenerationAiRequest?.(current.planId);
    } catch {
      // AI 取消通道异常时仍要落盘取消态；迟到响应由生成闸门拒绝。
    }
    const cancelled: ReviewPlanGenerationJob = {
      ...current,
      status: 'cancelled',
      errorCode: 'review_plan_generation_cancelled',
      updatedAt: this.options.deps.now(),
    };
    await this.options.deps.facade.saveGenerationJob(cancelled);
    const latest = await this.options.deps.facade.getGenerationJob(jobId);
    const currentBundle = await this.options.deps.facade.getCurrentPlanBundle(
      current.planId
    );
    if (
      latest?.status === 'cancelled' &&
      current.destination.kind === 'new_plan' &&
      !currentBundle
    ) {
      await this.options.deps.facade.updatePlanStatus(
        current.planId,
        'generation_cancelled',
        this.options.deps.now()
      );
    }
    return cancelled;
  }

  /** 恢复应用关闭前已经持久化的生成任务。 */
  public async resumePendingGenerationJobs(): Promise<
    ReviewPlanGenerationHandle[]
  > {
    const jobs = await this.options.deps.facade.listGenerationJobs();
    const handles: ReviewPlanGenerationHandle[] = [];
    for (const job of jobs) {
      if (!isReviewPlanGenerationInProgress(job.status)) continue;
      handles.push(await this.resumeGenerationJob(job.id));
    }
    return handles;
  }

  /** 从持久化任务恢复一个生成句柄；同一进程重复调用会复用原句柄。 */
  public async resumeGenerationJob(
    /** 待恢复的生成任务标识。 */
    jobId: string
  ): Promise<ReviewPlanGenerationHandle> {
    const previous = await this.options.deps.facade.getGenerationJob(jobId);
    if (!previous) throw new Error('review_plan_generation_job_not_found');
    if (!isReviewPlanGenerationInProgress(previous.status)) {
      throw new Error('review_plan_generation_job_not_resumable');
    }
    const inFlight = this.inFlightGenerations.get(jobId);
    if (inFlight)
      return { planId: previous.planId, jobId, completion: inFlight };
    return {
      planId: previous.planId,
      jobId,
      completion: this.trackGeneration(
        jobId,
        this.options.executeDirectionConfirmation(
          toReviewPlanGenerationConfirmationInput(previous),
          previous
        )
      ),
    };
  }

  /** 复用失败任务保存的输入，在原计划上重新生成。 */
  public retryGenerationJob(
    /** 待重试的持久化生成任务标识。 */
    jobId: string
  ): Promise<ReviewPlanGenerationHandle> {
    return this.restartCoordinator.retryGenerationJob(jobId);
  }

  /** 使用任务冻结输入重新生成；已有可用版本在新版本校验成功前保持激活。 */
  public regenerateGenerationJob(
    /** 待重新生成的持久化生成任务标识。 */
    jobId: string
  ): Promise<ReviewPlanGenerationHandle> {
    return this.restartCoordinator.regenerateGenerationJob(jobId);
  }

  /** 记录当前进程中的执行句柄，保证重复确认不会重复请求 AI。 */
  private trackGeneration(
    /** 持久化生成任务标识。 */
    jobId: string,
    /** 当前任务的唯一异步执行句柄。 */
    completion: Promise<ReviewPlanVersionBundle | null>
  ): Promise<ReviewPlanVersionBundle | null> {
    this.inFlightGenerations.set(jobId, completion);
    void completion.then(
      () => this.clearTrackedGeneration(jobId, completion),
      () => this.clearTrackedGeneration(jobId, completion)
    );
    return completion;
  }

  /** 只清理仍指向同一个执行句柄的记录。 */
  private clearTrackedGeneration(
    /** 持久化生成任务标识。 */
    jobId: string,
    /** 已完成的异步执行句柄。 */
    completion: Promise<ReviewPlanVersionBundle | null>
  ): void {
    if (this.inFlightGenerations.get(jobId) === completion)
      this.inFlightGenerations.delete(jobId);
  }
}
