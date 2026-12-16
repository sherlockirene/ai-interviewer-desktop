// 复习计划训练路径的纯状态投影：复用既有阶段评估和掌握度事实，不持久化状态。
import type { CardReviewMetadata } from 'renderer/application/domain/replay/review/types';
import type {
  CardReviewLog,
  PracticeAttempt,
  ReviewPlanExamResult,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import type { ReviewPlanStageEvaluationResult } from './ReviewPlanStageEvaluator';

/** 训练路径当前所在的产品阶段。 */
export type ReviewPlanTrainingStage =
  | 'baseline'
  | 'focus'
  | 'exam'
  | 'completed';

/** 当前阶段允许执行的下一动作；考试不是 DailyQueueItem。 */
export type ReviewPlanTrainingAction = 'practice' | 'exam' | 'completed';

/** 重点强化门槛的确定性展示事实。 */
export interface ReviewPlanFocusGates {
  /** 当前补强对象是否已经清零。 */
  againClear: boolean;
  /** 常规态统计最近两次“重来”；考试失败回退时包含尚未修复的失败卡。 */
  againRemainingCount: number;
  /** 曾经进入本轮补强判定的重来卡总数，用于展示真实分母。 */
  againCardCount: number;
  /** 已从最近两次重来窗口中退出的补强卡数。 */
  againClearedCardCount: number;
  /** 高优先级卡是否全部通过。 */
  highPriorityPassed: boolean;
  /** 当前已经通过的高优先级卡片数。 */
  highPriorityPassedCount: number;
  /** 计划中的高优先级卡片总数。 */
  highPriorityCardCount: number;
  /** 以掌握度达标卡片占比计算的整体通过率。 */
  overallPassRate: number;
  /** 当前已经通过的计划卡片数。 */
  passedCardCount: number;
  /** 当前计划卡片总数。 */
  cardCount: number;
  /** 整体通过率要求，默认采用计划路径的 80%。 */
  minimumOverallPassRate: number;
  /** 基线完成后的重点强化复习是否已经覆盖本轮目标卡，仅作事实展示，不作为解锁门槛。 */
  focusRoundComplete: boolean;
  /** 三项强化指标是否同时满足。 */
  allSatisfied: boolean;
}

/** 训练路径评估所需的事实输入。 */
export interface EvaluateReviewPlanTrainingPathInput {
  /** 当前不可变计划版本。 */
  bundle: ReviewPlanVersionBundle;
  /** 可能包含其他计划共享卡的完成态练习。 */
  attempts: readonly PracticeAttempt[];
  /** 按练习标识索引的 AI 单卡复盘。 */
  reviewsByAttemptId: Readonly<Record<string, CardReviewMetadata>>;
  /** 当前计划的 FSRS 状态迁移日志。 */
  reviewLogs?: readonly CardReviewLog[];
  /** 当前计划已经结算的考试记录，按追加顺序保存。 */
  examResults?: readonly ReviewPlanExamResult[];
  /** 整体通过率门槛；不传时使用稳定的默认计划标准。 */
  minimumOverallPassRate?: number;
  /** 本次确定性评估时间。 */
  evaluatedAt: number;
  /** 当前到期卡事实，交给既有阶段策略评估。 */
  dueCardIds?: readonly string[];
  /** 当前已完成到期卡事实，交给既有阶段策略评估。 */
  completedDueCardIds?: readonly string[];
}

/** 训练路径的无状态评估结果。 */
export interface ReviewPlanTrainingPath {
  /** 当前产品阶段。 */
  stage: ReviewPlanTrainingStage;
  /** 当前阶段对应的持久化阶段标识。 */
  activeStageId?: string;
  /** 当前唯一可执行动作。 */
  action: ReviewPlanTrainingAction;
  /** 当前阶段应处理的卡片集合。 */
  stageCardIds: string[];
  /** 当前需要重点练习的卡片集合。 */
  focusCardIds: string[];
  /** 进入考试动作时的乱序前卡片全集。 */
  examCardIds: string[];
  /** 是否已完成所有计划卡的首次有效作答。 */
  baselineComplete: boolean;
  /** 已完成首次有效作答的计划卡片数。 */
  baselineCompletedCardCount: number;
  /** 当前计划卡片总数。 */
  cardCount: number;
  /** 重点强化的可见门槛。 */
  focusGates: ReviewPlanFocusGates;
  /** 最新考试结果；历史结果仍在 examResults 中保留。 */
  latestExamResult?: ReviewPlanExamResult;
  /** 已追加的考试结果历史。 */
  examResults: ReviewPlanExamResult[];
  /** 复用既有阶段规则/策略评估，供调用方审计事实来源。 */
  stageEvaluation: ReviewPlanStageEvaluationResult;
}

const unique = (values: readonly string[]): string[] => [...new Set(values)];

const stableSeedHash = (value: string): number => {
  let hash = 2_166_136_261;
  for (const character of value) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16_777_619);
  }
  return hash >>> 0;
};

/** 使用会话标识生成稳定考试顺序，刷新同一会话不会重新洗牌。 */
export const orderReviewPlanExamCards = (
  /** 当前考试锁定的卡片集合。 */ cardIds: readonly string[],
  /** 由持久化会话提供的稳定种子。 */ seed: string
): string[] => orderReviewPlanCards(cardIds, seed);

/** 按会话种子生成稳定的随机顺序，供考试和巩固一轮复用。 */
export const orderReviewPlanCards = (
  /** 当前一轮锁定的卡片集合。 */ cardIds: readonly string[],
  /** 当前会话的稳定随机种子。 */ seed: string
): string[] =>
  unique(cardIds)
    .map((cardId, index) => ({
      cardId,
      index,
      order: stableSeedHash(`${seed}:${cardId}`),
    }))
    .sort((left, right) => left.order - right.order || left.index - right.index)
    .map(item => item.cardId);

export {
  evaluateReviewPlanTrainingPath,
  selectReviewPlanVersionExamResults,
} from './ReviewPlanTrainingPathEvaluator';
export {
  settleReviewPlanExam,
  settleReviewPlanExamFromAttempts,
  toReviewPlanExamCardResults,
} from './ReviewPlanExamSettlement';
export type {
  ReviewPlanExamAttemptScope,
  SettleReviewPlanExamFromAttemptsInput,
} from './ReviewPlanExamSettlement';
