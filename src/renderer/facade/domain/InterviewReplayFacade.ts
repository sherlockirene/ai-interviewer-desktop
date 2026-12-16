// Facade contract for interview replay data access.

import type { AiTaskCommitContext } from 'shared/ai/aiTaskCommit';
import type {
  InterviewCard,
  InterviewCardCreateInput,
  InterviewCardQuery,
  InterviewCardUpdate,
  InterviewListQuery,
  InterviewSession,
  InterviewSessionCreateInput,
  InterviewSessionUpdate,
  ReplayCardDetail,
  ReplayCardListItem,
} from 'shared/interview-replay/types';

export interface InterviewReplayFacade {
  listSessions: (query?: InterviewListQuery) => Promise<InterviewSession[]>;
  countSessions: (query?: InterviewListQuery) => Promise<number>;
  getSession: (id: string) => Promise<InterviewSession | null>;
  upsertSession: (
    input: InterviewSessionCreateInput
  ) => Promise<InterviewSession>;
  updateSession: (
    id: string,
    patch: InterviewSessionUpdate,
    commitContext?: AiTaskCommitContext
  ) => Promise<InterviewSession | null>;
  deleteSession: (id: string) => Promise<boolean>;
  /** Lists lightweight cards for replay list rendering. */
  listCardsLite: (
    interviewId: string,
    query?: InterviewCardQuery
  ) => Promise<ReplayCardListItem[]>;
  /** Lists full cards for export/batch operations; not for list rendering. */
  listFullCardsForExport: (
    interviewId: string,
    query?: InterviewCardQuery
  ) => Promise<InterviewCard[]>;
  /** 中文：按当前请求卡片读取此前已持久化的历史。 */
  listContextCardsBefore?: (
    /** 中文：请求所属会话。 */
    interviewId: string,
    /** 中文：请求对应的当前卡片。 */
    cardId: string,
    /** 中文：历史轮数上限。 */
    limit: number
  ) => Promise<InterviewCard[]>;
  getCardDetail?: (
    interviewId: string,
    cardId: string,
    options?: { signal?: AbortSignal }
  ) => Promise<ReplayCardDetail | null>;
  /** 中文：创建或更新卡片；AI 提交可携带版本身份防止迟到结果覆盖。 */
  upsertCard: (
    input: InterviewCardCreateInput,
    commitContext?: AiTaskCommitContext
  ) => Promise<InterviewCard>;
  updateCard: (
    interviewId: string,
    cardId: string,
    patch: InterviewCardUpdate,
    commitContext?: AiTaskCommitContext
  ) => Promise<InterviewCard | null>;
  deleteCard: (interviewId: string, cardId: string) => Promise<boolean>;
  countCards: (interviewId: string) => Promise<number>;
}
