// 为计划级 AI 诊断确定完整卡片证据的业务优先级。

import type {
  PracticeAttempt,
  ReviewPlanEvaluation,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { selectReviewPlanCompatibleAttempts } from './reviewPlanAttemptEvidenceSelector';

/** 一张候选证据卡及本次应保留的练习标识。 */
export interface ReviewPlanDiagnosisEvidenceCandidate {
  /** 真实原子卡片标识。 */
  cardId: string;
  /** 当前版本内按时间升序排列的练习标识。 */
  attemptIds: string[];
  /** 数值越小，预算不足时越优先保留。 */
  priorityRank: number;
}

/** 证据选择所需的确定性事实。 */
export interface SelectReviewPlanDiagnosisEvidenceInput {
  /** 当前不可变计划版本及其阶段、卡片。 */
  bundle: ReviewPlanVersionBundle;
  /** 当前确定性评估及其直接证据。 */
  evaluation: ReviewPlanEvaluation;
  /** 可能包含其他计划或旧版本的练习集合。 */
  attempts: PracticeAttempt[];
  /** 当前激活阶段；用于补充高价值证据。 */
  activeStageId?: string;
}

const attemptTime = (/** 一次完成态练习。 */ attempt: PracticeAttempt) =>
  attempt.completedAt ?? attempt.startedAt;

/**
 * 先保留触发事实直接引用的卡片，再补当前阶段高优先级和近期证据。
 * 本函数不做 token 裁剪，避免业务优先级进入公共预算工具。
 */
export const selectReviewPlanDiagnosisEvidence = (
  /** 当前计划、评估、练习与阶段游标。 */
  input: SelectReviewPlanDiagnosisEvidenceInput
): ReviewPlanDiagnosisEvidenceCandidate[] => {
  const attempts = selectReviewPlanCompatibleAttempts(input);
  const attemptById = new Map(attempts.map(attempt => [attempt.id, attempt]));
  const attemptsByCardId = new Map<string, PracticeAttempt[]>();
  for (const attempt of attempts) {
    const values = attemptsByCardId.get(attempt.cardId) ?? [];
    values.push(attempt);
    attemptsByCardId.set(attempt.cardId, values);
  }
  const directCardIds = new Set<string>();
  const directAttemptIds = new Set<string>();
  const directOrderByCardId = new Map<string, number>();
  let directOrder = 0;
  for (const trigger of input.evaluation.triggerReasons) {
    for (const evidence of trigger.evidence) {
      if (evidence.kind === 'card') {
        directCardIds.add(evidence.cardId);
        if (!directOrderByCardId.has(evidence.cardId)) {
          directOrderByCardId.set(evidence.cardId, directOrder++);
        }
      }
      if (evidence.kind !== 'practice_attempt') continue;
      const attempt = attemptById.get(evidence.attemptId);
      if (!attempt) continue;
      directAttemptIds.add(attempt.id);
      directCardIds.add(attempt.cardId);
      if (!directOrderByCardId.has(attempt.cardId)) {
        directOrderByCardId.set(attempt.cardId, directOrder++);
      }
    }
  }
  const cardOrder = new Map(
    input.bundle.cards.map((card, index) => [card.cardId, index])
  );
  return input.bundle.cards
    .map(card => {
      const cardAttempts = attemptsByCardId.get(card.cardId) ?? [];
      const directlyReferenced = cardAttempts.filter(attempt =>
        directAttemptIds.has(attempt.id)
      );
      const selectedAttempts =
        directlyReferenced.length > 0
          ? directlyReferenced
          : directCardIds.has(card.cardId)
            ? cardAttempts.slice(-2)
            : cardAttempts.slice(-1);
      const isDirect = directCardIds.has(card.cardId);
      const isActiveHigh =
        card.stageId === input.activeStageId && card.priority === 'high';
      return {
        cardId: card.cardId,
        attemptIds: selectedAttempts.map(attempt => attempt.id),
        priorityRank: isDirect ? 0 : isActiveHigh ? 1 : 2,
        directOrder:
          directOrderByCardId.get(card.cardId) ?? Number.MAX_SAFE_INTEGER,
        latestAt: attemptTime(
          cardAttempts.at(-1) ??
            ({
              startedAt: 0,
            } as PracticeAttempt)
        ),
      };
    })
    .sort(
      (left, right) =>
        left.priorityRank - right.priorityRank ||
        left.directOrder - right.directOrder ||
        right.latestAt - left.latestAt ||
        (cardOrder.get(left.cardId) ?? 0) - (cardOrder.get(right.cardId) ?? 0)
    )
    .map(
      ({ latestAt: _latestAt, directOrder: _directOrder, ...candidate }) =>
        candidate
    );
};
