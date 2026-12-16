// 复习计划当前版本与后台生成任务的纯展示优先级和提示映射。

import type {
  ReviewPlanGenerationJob,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { reviewPlanModelText } from './reviewPlanModelText';

/** 活动版本仍可用时展示的后台生成提示类型。 */
export type ReviewPlanGenerationNoticeKind =
  | 'system_fallback'
  | 'generation_failed'
  | 'generation_persistence_failed'
  | 'generation_cancelled'
  | 'generation_in_progress';

/** 活动版本区域需要显示的后台生成提示。 */
export interface ReviewPlanGenerationNotice {
  /** 稳定提示类型，供 UI 选择样式和测试定位。 */
  kind: ReviewPlanGenerationNoticeKind;
  /** 主要用户提示，不暴露底层异常。 */
  message: string;
  /** 兜底版本重生成期间或失败时的补充提示。 */
  secondaryMessage?: string;
}

/** 当前 bundle 与用户显式关注的生成任务。 */
export interface ResolveReviewPlanGenerationDisplayInput {
  /** 当前计划的可执行版本；缺失时只能展示生成任务。 */
  bundle?: ReviewPlanVersionBundle | null;
  /** 当前计划最近或显式指定的生成任务。 */
  job?: ReviewPlanGenerationJob;
}

/** 当前计划总览中 bundle 与 Job 的主次关系。 */
export interface ReviewPlanGenerationDisplay {
  /** 总览的主数据来源。 */
  primary: 'bundle' | 'job';
  /** active bundle 存在时的非阻塞提示。 */
  notice?: ReviewPlanGenerationNotice;
}

const IN_PROGRESS_STATUSES = new Set<ReviewPlanGenerationJob['status']>([
  'queued',
  'generating',
  'validating',
  'repairing',
]);

const getFallbackMessage = () =>
  reviewPlanModelText(
    'legacy.generationDisplay.fallback',
    'AI 生成失败，已创建系统兜底计划；可重新生成计划。'
  );
const getFailedMessage = () =>
  reviewPlanModelText(
    'legacy.generationDisplay.failed',
    '重新生成失败，当前仍保留原计划；可再次重试。'
  );
const getPersistenceFailedMessage = () =>
  reviewPlanModelText(
    'legacy.generationDisplay.persistenceFailed',
    '计划候选已生成，但最终版本尚未保存；可再次重试。'
  );
const getCancelledMessage = () =>
  reviewPlanModelText(
    'legacy.generationDisplay.cancelled',
    '本次生成已取消，当前版本保持不变；可调整后重试。'
  );
const getInProgressMessage = () =>
  reviewPlanModelText(
    'legacy.generationDisplay.inProgress',
    '正在重新生成计划，当前版本仍可继续复习。'
  );

/**
 * 只选择展示来源，不发起重新生成，也不改变任何业务状态。
 *
 * 有 active bundle 时即使 URL 携带 queued/failed Job，也必须保持 bundle
 * 为主；系统兜底版本的持久化 createdBy 是提示来源的优先事实。
 */
export const resolveReviewPlanGenerationDisplay = (
  /** 当前页面可见的 bundle 和 Job。 */
  input: ResolveReviewPlanGenerationDisplayInput
): ReviewPlanGenerationDisplay => {
  const { bundle, job } = input;
  if (!bundle) return { primary: 'job' };

  const isSystemFallback = bundle.version.createdBy === 'system';
  if (isSystemFallback) {
    if (job?.status === 'failed') {
      return {
        primary: 'bundle',
        notice: {
          kind: 'system_fallback',
          message: getFallbackMessage(),
          secondaryMessage: getFailedMessage(),
        },
      };
    }
    if (job && IN_PROGRESS_STATUSES.has(job.status)) {
      return {
        primary: 'bundle',
        notice: {
          kind: 'system_fallback',
          message: getFallbackMessage(),
          secondaryMessage: getInProgressMessage(),
        },
      };
    }
    return {
      primary: 'bundle',
      notice: { kind: 'system_fallback', message: getFallbackMessage() },
    };
  }

  if (job?.status === 'failed') {
    if (job.errorCode === 'review_plan_generation_persistence_failed') {
      return {
        primary: 'bundle',
        notice: {
          kind: 'generation_persistence_failed',
          message: getPersistenceFailedMessage(),
        },
      };
    }
    return {
      primary: 'bundle',
      notice: { kind: 'generation_failed', message: getFailedMessage() },
    };
  }
  if (job?.status === 'cancelled') {
    return {
      primary: 'bundle',
      notice: { kind: 'generation_cancelled', message: getCancelledMessage() },
    };
  }
  if (job && IN_PROGRESS_STATUSES.has(job.status)) {
    return {
      primary: 'bundle',
      notice: {
        kind: 'generation_in_progress',
        message: getInProgressMessage(),
      },
    };
  }
  return { primary: 'bundle' };
};
