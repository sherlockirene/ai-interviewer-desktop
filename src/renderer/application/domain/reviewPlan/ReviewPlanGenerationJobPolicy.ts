import type {
  ReviewPlanCreationDirection,
  ReviewPlanGenerationJob,
} from 'shared/review-plan/types';
import type { ConfirmReviewDirectionInput } from './ReviewPlanService';

/** 仍允许由进程恢复或继续执行的生成任务状态。 */
export const REVIEW_PLAN_GENERATION_IN_PROGRESS_STATUSES = new Set<
  ReviewPlanGenerationJob['status']
>(['queued', 'generating', 'validating', 'repairing']);

/** 判断生成任务是否仍可恢复执行。 */
export const isReviewPlanGenerationInProgress = (
  status: ReviewPlanGenerationJob['status']
): boolean => REVIEW_PLAN_GENERATION_IN_PROGRESS_STATUSES.has(status);

/** 为生成任务构造稳定的业务标识。 */
export const stableId = (
  /** 标识类别。 */ kind: string,
  /** 用户确认请求标识。 */ requestId: string,
  /** 同类标识内的可选序号。 */ suffix?: string | number
) =>
  `${kind}:${encodeURIComponent(requestId)}${suffix === undefined ? '' : `:${suffix}`}`;

/** 对比确认请求是否仍指向同一组冻结输入。 */
export const createConfirmationInputSignature = (
  /** 用户确认命令或已持久化生成任务。 */ input: Pick<
    ConfirmReviewDirectionInput,
    | 'directionProposalId'
    | 'direction'
    | 'directionInputFingerprint'
    | 'destination'
    | 'cards'
    | 'userOverrides'
    | 'optionalContext'
  >
): string =>
  JSON.stringify({
    directionProposalId: input.directionProposalId ?? null,
    direction: input.direction ?? null,
    directionInputFingerprint: input.directionInputFingerprint ?? null,
    destination: input.destination,
    cards: input.cards,
    userOverrides: input.userOverrides ?? null,
    optionalContext: input.optionalContext ?? null,
  });

/** 执行过程使用的不可变方向快照。 */
export interface ResolvedReviewPlanDirection {
  /** 可选 AI 方向提案标识。 */
  proposalId?: string;
  /** 用户确认时冻结的方向语义。 */
  direction: ReviewPlanCreationDirection;
  /** 方向来源输入的稳定指纹。 */
  inputFingerprint: string;
}

/** 重试时从旧任务临时带入的修复上下文；不写回 queued Job。 */
export interface ReviewPlanRestartContext {
  /** 上一次确定性校验发现的缺口。 */
  missingLabels: string[];
  /** 上一次候选产物标识。 */
  proposalArtifactId?: string;
}

/** 将生成任务中冻结的输入恢复为领域命令。 */
export const toReviewPlanGenerationConfirmationInput = (
  /** 已持久化的完整生成任务。 */ job: ReviewPlanGenerationJob
): ConfirmReviewDirectionInput => ({
  requestId: job.requestId,
  directionProposalId: job.directionProposalId,
  direction: job.direction,
  directionInputFingerprint: job.directionInputFingerprint,
  destination: job.destination,
  cards: job.cards,
  userOverrides: job.userOverrides,
  optionalContext: job.optionalContext,
});

/** 从旧任务构造一次新的 queued 重试快照。 */
export const createRestartGenerationJob = (
  /** 上一轮生成任务。 */ previous: ReviewPlanGenerationJob,
  /** 新一轮开始时间。 */ now: number
): ReviewPlanGenerationJob => ({
  ...previous,
  requestId: `${previous.requestId}:regenerate:${previous.attempt + 1}`,
  status: 'queued',
  attempt: previous.attempt + 1,
  missingLabels: [],
  completenessPercentage: undefined,
  proposalArtifactId: undefined,
  resultMode: undefined,
  warningCode: undefined,
  errorCode: undefined,
  updatedAt: now,
});
