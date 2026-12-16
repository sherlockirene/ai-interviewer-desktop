// 总览页生成任务的确定性选择与状态门禁。
import {
  type ReviewPlanGenerationJob,
  isReviewPlanGenerationActiveStatus,
  isReviewPlanGenerationTerminalStatus,
} from 'shared/review-plan/types';
import { findLatestGenerationJob } from './ReviewPlanOverviewLogic';

/** 总览当前生成任务选择所需的路由与计划上下文。 */
export interface ReviewPlanGenerationSelectionInput {
  /** 已加载的持久化生成任务。 */
  jobs: ReviewPlanGenerationJob[];
  /** 当前已加载计划的标识；计划未加载时为空。 */
  selectedPlanId?: string;
  /** URL 携带的计划标识，即使对应计划尚未加载也要保留边界。 */
  routePlanId?: string;
  /** URL 显式指定的生成任务标识。 */
  selectedJobId?: string;
}

/** 总览生成遮罩、重试入口和状态提示共用的任务选择结果。 */
export interface ReviewPlanGenerationSelection {
  /** 当前上下文下应该展示的任务。 */
  selectedJob?: ReviewPlanGenerationJob;
  /** 当前仍在执行、需要阻塞页面操作的任务。 */
  activeGenerationJob?: ReviewPlanGenerationJob;
  /** 没有已选计划时阻塞全页生成态的任务。 */
  blockingGenerationJob?: ReviewPlanGenerationJob;
  /** 当前计划允许重试或重新生成的最近终态任务。 */
  regenerationJob?: ReviewPlanGenerationJob;
}

/**
 * 按计划边界选择生成任务。
 *
 * 计划已加载时只接受该计划的显式任务或最近任务；计划尚未加载但 URL
 * 携带了标识时不回退到全局最新任务，避免把别的计划的生成遮罩显示出来。
 */
export const selectReviewPlanGenerationJobs = ({
  jobs,
  selectedPlanId,
  routePlanId,
  selectedJobId,
}: ReviewPlanGenerationSelectionInput): ReviewPlanGenerationSelection => {
  const explicitJob = selectedJobId
    ? jobs.find(job => job.id === selectedJobId)
    : undefined;
  const planScope = selectedPlanId ?? routePlanId;
  const latestPlanJob = findLatestGenerationJob(jobs, planScope);
  const latestRegeneratablePlanJob = findLatestGenerationJob(
    jobs.filter(job => isReviewPlanGenerationTerminalStatus(job.status)),
    planScope
  );
  const selectedJob = selectedPlanId
    ? explicitJob?.planId === selectedPlanId
      ? explicitJob
      : latestPlanJob
    : (explicitJob ??
      latestPlanJob ??
      (routePlanId || selectedJobId
        ? undefined
        : findLatestGenerationJob(jobs)));
  const activeGenerationJob =
    selectedJob && isReviewPlanGenerationActiveStatus(selectedJob.status)
      ? selectedJob
      : undefined;
  const blockingGenerationJob = !selectedPlanId ? selectedJob : undefined;
  const regenerationJob = selectedPlanId
    ? selectedJob && isReviewPlanGenerationTerminalStatus(selectedJob.status)
      ? selectedJob
      : latestRegeneratablePlanJob
    : explicitJob && isReviewPlanGenerationTerminalStatus(explicitJob.status)
      ? explicitJob
      : latestRegeneratablePlanJob;

  return {
    selectedJob,
    activeGenerationJob,
    blockingGenerationJob,
    regenerationJob,
  };
};
