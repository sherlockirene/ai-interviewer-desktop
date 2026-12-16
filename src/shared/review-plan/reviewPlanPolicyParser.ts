// 复习计划阶段策略的持久化读取与稳定错误边界。

import type { ReviewPlanStagePolicy } from './stagePolicyTypes';
import { isReviewPlanStagePolicy } from './stagePolicyTypes';

/** 阶段策略读取时用于诊断的稳定业务标识。 */
export interface PolicyReadContext {
  /** 发生读取错误的长期计划标识。 */
  planId?: string;
  /** 发生读取错误的不可变版本标识。 */
  versionId?: string;
  /** 发生读取错误的阶段标识。 */
  stageId?: string;
}

/** 阶段策略读取失败时对外承诺的稳定错误码。 */
export type ReviewPlanPolicyReadErrorCode =
  | 'review_plan_policy_invalid'
  | 'review_plan_policy_version_unsupported';

/** 不携带原始 policyJson 的阶段策略读取错误。 */
export class ReviewPlanPolicyReadError extends Error {
  /** 可供跨进程和页面判断的稳定错误码。 */
  public readonly code: ReviewPlanPolicyReadErrorCode;

  /** 触发错误的计划、版本和阶段上下文。 */
  public readonly context: PolicyReadContext;

  /** 触发错误的长期计划标识。 */
  public readonly planId?: string;

  /** 触发错误的不可变版本标识。 */
  public readonly versionId?: string;

  /** 触发错误的阶段标识。 */
  public readonly stageId?: string;

  constructor(
    /** 稳定错误码。 */
    code: ReviewPlanPolicyReadErrorCode,
    /** 不包含原始 JSON 的业务上下文。 */
    context: PolicyReadContext
  ) {
    super(code);
    this.name = 'ReviewPlanPolicyReadError';
    this.code = code;
    this.context = { ...context };
    this.planId = context.planId;
    this.versionId = context.versionId;
    this.stageId = context.stageId;
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const invalid = (context: PolicyReadContext): ReviewPlanPolicyReadError =>
  new ReviewPlanPolicyReadError('review_plan_policy_invalid', context);

const unsupported = (
  context: PolicyReadContext
): ReviewPlanPolicyReadError =>
  new ReviewPlanPolicyReadError(
    'review_plan_policy_version_unsupported',
    context
  );

/** 严格恢复 policyJson；仅空值和空白字符串允许继续走 legacy。 */
export const parseReviewPlanPolicy = (
  /** 数据库中的阶段策略 JSON 文本。 */
  value: unknown,
  /** 发生读取错误时附带的业务标识。 */
  context: PolicyReadContext
): ReviewPlanStagePolicy | undefined => {
  if (value == null || (typeof value === 'string' && value.trim() === '')) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw invalid(context);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(value) as unknown;
  } catch {
    throw invalid(context);
  }
  if (!isRecord(parsed)) {
    throw invalid(context);
  }
  if (typeof parsed.policyVersion !== 'string') {
    throw invalid(context);
  }
  if (parsed.policyVersion !== 'stage-policy-v1') {
    throw unsupported(context);
  }
  if (!isReviewPlanStagePolicy(parsed)) {
    throw invalid(context);
  }
  return parsed;
};
