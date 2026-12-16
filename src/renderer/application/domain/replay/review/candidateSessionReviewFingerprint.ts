// 面试者整轮复盘的确定性输入指纹。

import { sha256 } from 'renderer/shared/utils';

/** 计算整轮复盘实际聚合输入的稳定指纹。 */
export const resolveCandidateSessionReviewInputHash = async (
  /** 当前会话全部完整卡片。 */
  cards: ReadonlyArray<{
    /** 稳定卡片 ID。 */
    cardId: string;
    /** 原始问题文本。 */
    questionText: string;
    /** 原始创建时间，用于恢复题序。 */
    createdAt: number;
    /** 可能包含 ready 单卡复盘的 metadata。 */
    metadata?: Record<string, unknown>;
  }>
): Promise<string> => {
  const snapshots = [...cards]
    .sort(
      (left, right) =>
        left.createdAt - right.createdAt ||
        left.cardId.localeCompare(right.cardId)
    )
    .map(card => ({
      cardId: card.cardId,
      questionText: card.questionText.trim(),
      review: card.metadata?.review ?? null,
    }));
  return sha256(JSON.stringify(snapshots));
};
