// 总览页生成、重试和取消动作的页面编排，不承载生成领域规则。
import type {
  ReviewPlanGenerationHandle,
  ReviewPlanService,
} from 'renderer/application/domain/reviewPlan/ReviewPlanService';
import type { ReviewPlanGenerationJob } from 'shared/review-plan/types';

type GenerationService = Pick<
  ReviewPlanService,
  'retryGenerationJob' | 'regenerateGenerationJob' | 'cancelGenerationJob'
>;

type SetGenerationParams = (params: {
  planId: string;
  jobId?: string;
}) => void;

/** 总览生成动作所需的持久化任务和页面回调。 */
export interface ReviewPlanGenerationActionsInput {
  /** 当前仍在执行的任务；存在时提供真实取消入口。 */
  activeGenerationJob?: ReviewPlanGenerationJob;
  /** 当前可重试或重新生成的终态任务。 */
  regenerationJob?: ReviewPlanGenerationJob;
  /** 创建生成服务，保持页面不直接依赖服务实例生命周期。 */
  createService: () => GenerationService;
  /** 任务动作后的快照刷新。 */
  load: () => Promise<unknown>;
  /** 使旧轮次加载结果失效。 */
  onBumpMutationVersion: () => void;
  /** 更新页面 URL 状态。 */
  setParams: SetGenerationParams;
  /** 取消成功后替换页面内任务快照。 */
  onReplaceJob?: (job: ReviewPlanGenerationJob) => void;
  /** 当前正在取消的任务标识。 */
  cancellingJobId?: string;
  /** 设置取消中的任务标识。 */
  setCancellingJobId?: (jobId: string | undefined) => void;
}

/** 总览可直接绑定的生成动作。 */
export interface ReviewPlanGenerationActions {
  onRegeneratePlan?: () => Promise<void>;
  onCancelGeneration?: () => Promise<void>;
}

const TERMINAL_STATUSES: readonly ReviewPlanGenerationJob['status'][] = [
  'failed',
  'cancelled',
];

/** 创建重新生成/重试与真实取消动作，统一处理导航和刷新。 */
export const createReviewPlanGenerationActions = ({
  activeGenerationJob,
  cancellingJobId,
  createService,
  load,
  onBumpMutationVersion,
  onReplaceJob,
  regenerationJob,
  setCancellingJobId,
  setParams,
}: ReviewPlanGenerationActionsInput): ReviewPlanGenerationActions => {
  const onRegeneratePlan = regenerationJob
    ? async () => {
        onBumpMutationVersion();
        const service = createService();
        const handle: ReviewPlanGenerationHandle = TERMINAL_STATUSES.includes(
          regenerationJob.status
        )
          ? await service.retryGenerationJob(regenerationJob.id)
          : await service.regenerateGenerationJob(regenerationJob.id);
        setParams({ jobId: handle.jobId, planId: handle.planId });
        await load();
        void handle.completion.catch(() => undefined).finally(() => load());
      }
    : undefined;

  const onCancelGeneration = activeGenerationJob
    ? async () => {
        if (cancellingJobId === activeGenerationJob.id) return;
        setCancellingJobId?.(activeGenerationJob.id);
        onBumpMutationVersion();
        try {
          const cancelled = await createService().cancelGenerationJob(
            activeGenerationJob.id
          );
          onReplaceJob?.(cancelled);
          // 清理旧 jobId，避免刷新后继续选中已取消的遮罩实例。
          setParams({ planId: cancelled.planId });
          await load();
        } catch {
          // 取消与后台完成可能同时发生；刷新真实任务状态，不能留下未处理的点击异常。
          await load();
        } finally {
          setCancellingJobId?.(undefined);
        }
      }
    : undefined;

  return { onCancelGeneration, onRegeneratePlan };
};
