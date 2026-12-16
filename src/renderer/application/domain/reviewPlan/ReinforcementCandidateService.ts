// 从计划练习事实中确定性生成自主强化候选，不调用 AI。
import type { CardReviewMetadata } from 'renderer/application/domain/replay/review/types';
import type {
  PracticeAttempt,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { selectReviewPlanCompatibleAttempts } from './reviewPlanAttemptEvidenceSelector';

/** 一张可由用户加入本次自主强化的计划卡片。 */
export interface ReinforcementCandidate {
  /** 全局原子卡片标识。 */
  cardId: string;
  /** 卡片问题标题。 */
  title: string;
  /** 当前计划中的训练理由。 */
  detail: string;
  /** 最近一次可用 AI 复盘总分。 */
  latestAiScore?: number;
  /** 系统是否根据真实证据优先推荐。 */
  recommended: boolean;
  /** 推荐或保留为手动候选的可解释原因。 */
  reasons: string[];
}

/** 自主强化候选计算参数。 */
export interface BuildReinforcementCandidatesInput {
  /** 当前不可变计划版本。 */
  bundle: ReviewPlanVersionBundle;
  /** 按卡片标识索引的真实问题标题。 */
  cardTitles: Readonly<Record<string, string>>;
  /** 当前计划已持久化的历次练习。 */
  attempts: PracticeAttempt[];
  /** 按练习标识索引的 AI 单卡复盘。 */
  reviewsByAttemptId: Readonly<Record<string, CardReviewMetadata>>;
}

const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 } as const;

/** 低分、弱自评和未覆盖优先，其余计划卡仍允许用户手动选择。 */
export const buildReinforcementCandidates = (
  /** 计划、标题和练习事实。 */ input: BuildReinforcementCandidatesInput
): ReinforcementCandidate[] => {
  const compatibleAttempts = selectReviewPlanCompatibleAttempts({
    bundle: input.bundle,
    attempts: input.attempts,
  });
  return input.bundle.cards
    .map(card => {
      const attempts = compatibleAttempts
        .filter(
          attempt =>
            attempt.cardId === card.cardId
        )
        .sort(
          (left, right) =>
            (right.completedAt ?? right.startedAt) -
            (left.completedAt ?? left.startedAt)
        );
      const latest = attempts[0];
      const latestAiScore = latest
        ? input.reviewsByAttemptId[latest.id]?.scoreProfile?.totalScore
        : undefined;
      const reasons: string[] = [];
      if (!latest) reasons.push('尚未练习');
      if (typeof latestAiScore === 'number' && latestAiScore < 70)
        reasons.push('AI 评分偏低');
      if (latest?.selfRating === 'again' || latest?.selfRating === 'hard')
        reasons.push('最近自评需巩固');
      if (
        typeof latestAiScore === 'number' &&
        latestAiScore < 65 &&
        (latest?.selfRating === 'good' || latest?.selfRating === 'easy')
      )
        reasons.push('自评与 AI 判断差异明显');
      return {
        cardId: card.cardId,
        title: input.cardTitles[card.cardId] ?? card.reason,
        detail: card.reason,
        latestAiScore,
        recommended: reasons.length > 0,
        reasons,
        priority: card.priority,
      };
    })
    .sort(
      (left, right) =>
        Number(right.recommended) - Number(left.recommended) ||
        (left.latestAiScore ?? Number.MAX_SAFE_INTEGER) -
          (right.latestAiScore ?? Number.MAX_SAFE_INTEGER) ||
        PRIORITY_ORDER[left.priority] - PRIORITY_ORDER[right.priority] ||
        left.cardId.localeCompare(right.cardId)
    )
    .map(({ priority: _priority, ...candidate }) => candidate);
};
