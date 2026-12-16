// 复用确定性诊断矩阵所需的计划、练习和单卡复盘事实。
import type { CardReviewMetadata } from 'renderer/application/domain/replay/review/types';
import type {
  PracticeAttempt,
  ReviewPlan,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { evaluateReviewPlanDeterministically } from '../ReviewPlanEvaluationService';

/** 诊断矩阵统一使用的当前时间。 */
export const NOW = Date.parse('2026-07-29T10:00:00+08:00');
/** 诊断矩阵统一使用的自然日毫秒数。 */
export const DAY_MS = 86_400_000;

/** 构造可覆盖阶段停滞和多卡诊断的计划。 */
export const bundle = (
  /** 当前计划生命周期。 */ status: ReviewPlan['status'] = 'active'
): ReviewPlanVersionBundle => ({
  plan: {
    id: 'plan-1',
    status,
    currentVersionId: 'version-1',
    graphSchemaVersion: 1,
    createdAt: NOW - 10 * DAY_MS,
    updatedAt: NOW,
  },
  version: {
    id: 'version-1',
    planId: 'plan-1',
    versionNumber: 1,
    title: '核心逻辑测试计划',
    goal: '验证诊断边界',
    rationale: '固定测试事实',
    durationDays: 14,
    dailyMinutes: 20,
    intensity: 'standard',
    successCriteria: [{ type: 'card_coverage', rate: 1 }],
    createdBy: 'system',
    createdAt: NOW - 10 * DAY_MS,
  },
  stages: [
    {
      id: 'stage-1',
      planVersionId: 'version-1',
      order: 1,
      title: '核心阶段',
      objective: '连续稳定作答',
      focusAreas: ['完整度'],
      successCriteria: [{ type: 'rating_streak', rating: 'good', count: 3 }],
      kind: 'main',
    },
  ],
  cards: ['card-1', 'card-2'].map(cardId => ({
    planVersionId: 'version-1',
    stageId: 'stage-1',
    cardId,
    priority: 'high' as const,
    reason: '固定测试卡',
    source: 'existing_card' as const,
  })),
  newCardIntents: [],
});

/** 构造一条指定卡片、时间和自评的完成态练习。 */
export const attempt = (
  /** 练习稳定标识。 */ id: string,
  /** 被练习的卡片。 */ cardId: string,
  /** 完成时间。 */ completedAt: number,
  /** 最终自评。 */ rating: PracticeAttempt['selfRating'] = 'good'
): PracticeAttempt => ({
  id,
  cardId,
  planId: 'plan-1',
  planVersionId: 'version-1',
  practiceMode: 'scheduled',
  answerText: '固定回答',
  audioBindings: [],
  selfRating: rating,
  cardSnapshot: {
    cardId,
    contentVersion: 1,
    questionText: `问题 ${cardId}`,
    capturedAt: completedAt - 1_000,
  },
  status: 'completed',
  startedAt: completedAt - 1_000,
  completedAt,
});

/** 构造带指定分数的可用单卡复盘。 */
export const review = (/** AI 总分。 */ score: number) =>
  ({ status: 'ready', scoreProfile: { totalScore: score } }) as CardReviewMetadata;

/** 返回当前评估的诊断标识集合。 */
export const diagnosisIds = (
  /** 评估参数。 */ input: Parameters<
    typeof evaluateReviewPlanDeterministically
  >[0]
) =>
  evaluateReviewPlanDeterministically(input).diagnoses.map(item => item.id);
