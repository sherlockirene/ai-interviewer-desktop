// Repository contract for querying card snapshots.

import type { InterviewCardSnapshot } from './InterviewCardSnapshot';

/**
 * Stable repository interface for card queries and active card management.
 */
export interface InterviewCardRepository {
  /** 中文：读取失败时仅返回能够确认会话和顺序的安全内存快照。 */
  getSafeBeforeForFallback?(
    /** 中文：请求所属会话。 */
    sessionId: string,
    /** 中文：当前问题卡片。 */
    cardId: string,
    /** 中文：最多保留的历史轮数。 */
    limit: number
  ): InterviewCardSnapshot[];
  /** 中文：从指定会话读取当前卡片之前的完整上下文快照。 */
  getBeforeForContext?(
    /** 中文：请求所属会话，防止跨会话混入历史。 */
    sessionId: string,
    /** 中文：当前问题卡片，不加入历史。 */
    cardId: string,
    /** 中文：最多读取的历史轮数。 */
    limit: number
  ): Promise<InterviewCardSnapshot[]>;
  getAll(): InterviewCardSnapshot[];
  getById(cardId: string): InterviewCardSnapshot | undefined;
  getBefore(cardId: string, limit: number): InterviewCardSnapshot[];
  getActiveCardId(): string | null;
  setActiveCardId(cardId: string | null): void;
  removeCard(cardId: string): void;
}
