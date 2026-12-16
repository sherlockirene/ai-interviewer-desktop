// Renderer facade backed by the preload interview replay API.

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
import type { InterviewReplayFacade } from '../domain/InterviewReplayFacade';
import { getReplayCardDetailCache } from './replayCardDetailCache';

type PreloadInterviewReplayApi = {
  /** 中文：按当前卡片边界读取短期记忆历史。 */
  listContextCardsBefore?: (
    /** 中文：请求所属的面试会话。 */
    interviewId: string,
    /** 中文：当前请求卡片边界。 */
    cardId: string,
    /** 中文：历史轮数上限。 */
    limit: number
  ) => Promise<InterviewCard[]>;
  listSessions?: (query?: InterviewListQuery) => Promise<InterviewSession[]>;
  countSessions?: (query?: InterviewListQuery) => Promise<number>;
  getSession?: (id: string) => Promise<InterviewSession | null>;
  upsertSession?: (
    input: InterviewSessionCreateInput
  ) => Promise<InterviewSession>;
  updateSession?: (
    id: string,
    patch: InterviewSessionUpdate,
    commitContext?: AiTaskCommitContext
  ) => Promise<InterviewSession | null>;
  deleteSession?: (id: string) => Promise<boolean>;
  listCards?: (
    interviewId: string,
    query?: InterviewCardQuery
  ) => Promise<InterviewCard[]>;
  listCardsLite?: (
    interviewId: string,
    query?: InterviewCardQuery
  ) => Promise<ReplayCardListItem[]>;
  getCardDetail?: (
    interviewId: string,
    cardId: string,
    requestId?: string
  ) => Promise<ReplayCardDetail | null>;
  cancelCardDetail?: (requestId: string) => Promise<void>;
  upsertCard?: (
    input: InterviewCardCreateInput,
    commitContext?: AiTaskCommitContext
  ) => Promise<InterviewCard>;
  updateCard?: (
    interviewId: string,
    cardId: string,
    patch: InterviewCardUpdate,
    commitContext?: AiTaskCommitContext
  ) => Promise<InterviewCard | null>;
  deleteCard?: (interviewId: string, cardId: string) => Promise<boolean>;
  countCards?: (interviewId: string) => Promise<number>;
};

const getApp = () => (typeof window === 'undefined' ? undefined : window.App);

const getReplayApi = (): PreloadInterviewReplayApi | undefined =>
  getApp()?.interviewReplay;

/** 中文：示例数据写入前确认持久化接口已完整暴露，避免把本地回退值当成已落库。 */
export const isPreloadInterviewReplayAvailable = (): boolean => {
  const api = getReplayApi();
  return Boolean(
    api?.listSessions &&
      api.upsertSession &&
      api.deleteSession &&
      api.listCards &&
      api.upsertCard &&
      api.deleteCard
  );
};

/**
 * Preload-backed interview replay facade for renderer usage.
 */
export class PreloadInterviewReplayFacade implements InterviewReplayFacade {
  public async listContextCardsBefore(
    interviewId: string,
    cardId: string,
    limit: number
  ): Promise<InterviewCard[]> {
    const api = getReplayApi();
    if (!api?.listContextCardsBefore)
      throw new Error('interview_replay_context_bridge_unavailable');
    return api.listContextCardsBefore(interviewId, cardId, limit);
  }
  public async listSessions(
    query?: InterviewListQuery
  ): Promise<InterviewSession[]> {
    const api = getReplayApi();
    if (!api?.listSessions)
      throw new Error('interview_replay_bridge_unavailable');
    return api.listSessions(query);
  }

  public async countSessions(query?: InterviewListQuery): Promise<number> {
    const api = getReplayApi();
    if (!api?.countSessions)
      throw new Error('interview_replay_bridge_unavailable');
    return api.countSessions(query);
  }

  public async getSession(id: string): Promise<InterviewSession | null> {
    return (await getReplayApi()?.getSession?.(id)) ?? null;
  }

  public async upsertSession(
    input: InterviewSessionCreateInput
  ): Promise<InterviewSession> {
    const fallback: InterviewSession = {
      id: input.id,
      title: input.title,
      description: input.description ?? '',
      interviewer: input.interviewer ?? '',
      startedAt: input.startedAt,
      endedAt: input.endedAt ?? null,
      tags: input.tags ?? [],
      metadata: input.metadata ?? {},
    };
    const api = getReplayApi();
    if (!api) return fallback;
    return getReplayCardDetailCache(api).mutate(
      input.id,
      undefined,
      async () => (await api.upsertSession?.(input)) ?? fallback
    );
  }

  public async updateSession(
    id: string,
    patch: InterviewSessionUpdate,
    commitContext?: AiTaskCommitContext
  ): Promise<InterviewSession | null> {
    const api = getReplayApi();
    if (!api) return null;
    return getReplayCardDetailCache(api).mutate(
      id,
      undefined,
      async () => (await api.updateSession?.(id, patch, commitContext)) ?? null
    );
  }

  public async deleteSession(id: string): Promise<boolean> {
    const api = getReplayApi();
    if (!api) return false;
    return getReplayCardDetailCache(api).mutate(
      id,
      undefined,
      async () => (await api.deleteSession?.(id)) ?? false
    );
  }

  public async listFullCardsForExport(
    interviewId: string,
    query?: InterviewCardQuery
  ): Promise<InterviewCard[]> {
    return (await getReplayApi()?.listCards?.(interviewId, query)) ?? [];
  }

  public async listCardsLite(
    interviewId: string,
    query?: InterviewCardQuery
  ): Promise<ReplayCardListItem[]> {
    return (await getReplayApi()?.listCardsLite?.(interviewId, query)) ?? [];
  }

  public async getCardDetail(
    interviewId: string,
    cardId: string,
    options?: { signal?: AbortSignal }
  ): Promise<ReplayCardDetail | null> {
    const replayApi = getReplayApi();
    const signal = options?.signal;
    if (!replayApi || signal?.aborted) {
      return null;
    }
    return getReplayCardDetailCache(replayApi).read(
      interviewId,
      cardId,
      async () => {
        const requestId = `detail-${interviewId}-${cardId}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
        const onAbort = () => {
          void replayApi?.cancelCardDetail?.(requestId);
        };
        signal?.addEventListener('abort', onAbort, { once: true });
        try {
          return (
            (await replayApi?.getCardDetail?.(
              interviewId,
              cardId,
              requestId
            )) ?? null
          );
        } finally {
          signal?.removeEventListener('abort', onAbort);
        }
      },
      signal
    );
  }

  public async upsertCard(
    input: InterviewCardCreateInput,
    commitContext?: AiTaskCommitContext
  ): Promise<InterviewCard> {
    const fallback: InterviewCard = {
      cardId: input.cardId,
      interviewId: input.interviewId,
      questionText: input.questionText,
      answerText: input.answerText,
      summary: input.summary,
      keyPoints: input.keyPoints,
      explanation: input.explanation,
      reasoning: input.reasoning,
      createdAt: input.createdAt,
      tags: input.tags,
      metadata: input.metadata,
      inputImages: input.inputImages,
      finalTokenUsage: input.finalTokenUsage,
      provider: input.provider,
      /** 中文：IPC 不可用时仍保持模型元数据契约。 */
      model: input.model,
      /** 中文：IPC 不可用时仍保持性能元数据契约。 */
      performance: input.performance,
    };
    const api = getReplayApi();
    if (!api) return fallback;
    return getReplayCardDetailCache(api).mutate(
      input.interviewId,
      input.cardId,
      async () => (await api.upsertCard?.(input, commitContext)) ?? fallback
    );
  }

  public async updateCard(
    interviewId: string,
    cardId: string,
    patch: InterviewCardUpdate,
    commitContext?: AiTaskCommitContext
  ): Promise<InterviewCard | null> {
    const api = getReplayApi();
    if (!api) return null;
    return getReplayCardDetailCache(api).mutate(
      interviewId,
      cardId,
      async () =>
        (await api.updateCard?.(interviewId, cardId, patch, commitContext)) ??
        null
    );
  }

  public async deleteCard(
    interviewId: string,
    cardId: string
  ): Promise<boolean> {
    const api = getReplayApi();
    if (!api) return false;
    return getReplayCardDetailCache(api).mutate(
      interviewId,
      cardId,
      async () => (await api.deleteCard?.(interviewId, cardId)) ?? false
    );
  }

  public async countCards(interviewId: string): Promise<number> {
    return getReplayApi()?.countCards?.(interviewId) ?? 0;
  }
}

export const createPreloadInterviewReplayFacade = (): InterviewReplayFacade =>
  new PreloadInterviewReplayFacade();
