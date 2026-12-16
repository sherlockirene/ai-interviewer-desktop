import type {
  ReviewPlanGenerationJob,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import {
  type ReviewPlanRestartContext,
  createRestartGenerationJob,
  toReviewPlanGenerationConfirmationInput,
} from './ReviewPlanGenerationJobPolicy';
import type {
  ConfirmReviewDirectionInput,
  ReviewPlanGenerationHandle,
  ReviewPlanServiceDependencies,
} from './ReviewPlanService';

interface ReviewPlanGenerationRestartOptions {
  deps: Pick<ReviewPlanServiceDependencies, 'facade' | 'now'>;
  executeDirectionConfirmation: (
    input: ConfirmReviewDirectionInput,
    initialJob: ReviewPlanGenerationJob,
    expectedBaseBundle?: ReviewPlanVersionBundle | null,
    restartContext?: ReviewPlanRestartContext
  ) => Promise<ReviewPlanVersionBundle | null>;
  trackGeneration: (
    jobId: string,
    completion: Promise<ReviewPlanVersionBundle | null>
  ) => Promise<ReviewPlanVersionBundle | null>;
}

/** 生成任务重试/重生成的并发锁与重启流程。 */
export class ReviewPlanGenerationRestartCoordinator {
  private readonly inFlightRestarts = new Map<
    string,
    Promise<ReviewPlanGenerationHandle>
  >();

  public constructor(
    private readonly options: ReviewPlanGenerationRestartOptions
  ) {}

  /** 复用失败或取消任务保存的输入，在原计划上重新生成。 */
  public retryGenerationJob(
    /** 待重试的持久化生成任务标识。 */ jobId: string
  ): Promise<ReviewPlanGenerationHandle> {
    return this.getOrStartRestart(jobId, true);
  }

  /** 使用任务冻结输入重新生成；已有版本保持激活。 */
  public regenerateGenerationJob(
    /** 待重新生成的持久化生成任务标识。 */ jobId: string
  ): Promise<ReviewPlanGenerationHandle> {
    return this.getOrStartRestart(jobId, false);
  }

  /** 在同一进程内合并同一任务的 retry/regenerate 请求。 */
  private getOrStartRestart(
    /** 待重试或重生成的生成任务标识。 */ jobId: string,
    /** 是否保留旧候选和缺口进行定向修复。 */ preserveRepairContext: boolean
  ): Promise<ReviewPlanGenerationHandle> {
    const inFlight = this.inFlightRestarts.get(jobId);
    if (inFlight) return inFlight;
    const restart = this.restartGenerationJob(jobId, preserveRepairContext);
    this.inFlightRestarts.set(jobId, restart);
    void restart.then(
      handle => {
        void handle.completion.then(
          () => this.clearRestart(jobId, restart),
          () => this.clearRestart(jobId, restart)
        );
      },
      () => this.clearRestart(jobId, restart)
    );
    return restart;
  }

  /** 清理仍指向同一次重生成执行链的任务级锁。 */
  private clearRestart(
    /** 持久化生成任务标识。 */ jobId: string,
    /** 已登记的重生成句柄。 */ restart: Promise<ReviewPlanGenerationHandle>
  ): void {
    if (this.inFlightRestarts.get(jobId) === restart)
      this.inFlightRestarts.delete(jobId);
  }

  /** 按定向修复或全新生成语义恢复冻结输入。 */
  private async restartGenerationJob(
    /** 待重试或重生成的生成任务标识。 */ jobId: string,
    /** 是否保留旧候选和缺口进行定向修复。 */ preserveRepairContext: boolean
  ): Promise<ReviewPlanGenerationHandle> {
    const previous = await this.options.deps.facade.getGenerationJob(jobId);
    if (!previous) throw new Error('review_plan_generation_job_not_found');
    if (
      preserveRepairContext &&
      previous.status !== 'failed' &&
      previous.status !== 'cancelled'
    ) {
      throw new Error('review_plan_generation_job_not_retryable');
    }
    if (
      !preserveRepairContext &&
      previous.status !== 'failed' &&
      previous.status !== 'succeeded'
    ) {
      throw new Error('review_plan_generation_job_not_regeneratable');
    }
    const currentBundle = await this.options.deps.facade.getCurrentPlanBundle(
      previous.planId
    );
    const restartContext: ReviewPlanRestartContext | undefined =
      preserveRepairContext
        ? {
            missingLabels: previous.missingLabels,
            proposalArtifactId: previous.proposalArtifactId,
          }
        : undefined;
    const retryJob = createRestartGenerationJob(
      previous,
      this.options.deps.now()
    );
    await this.options.deps.facade.saveGenerationJob(retryJob);
    if (previous.destination.kind === 'new_plan' && !currentBundle) {
      await this.options.deps.facade.updatePlanStatus(
        previous.planId,
        'generating',
        this.options.deps.now()
      );
    }
    const input = toReviewPlanGenerationConfirmationInput(retryJob);
    return {
      planId: retryJob.planId,
      jobId: retryJob.id,
      completion: this.options.trackGeneration(
        retryJob.id,
        this.options.executeDirectionConfirmation(
          input,
          retryJob,
          currentBundle,
          restartContext
        )
      ),
    };
  }
}
