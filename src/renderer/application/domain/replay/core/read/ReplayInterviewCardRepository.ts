import {
  buildStructuredStreamDelta,
  createInitialStructuredStreamSnapshot,
} from 'lib/ai/taskSpecs/stream/structuredAnswerDeltaAssembler';
// Replay-backed card repository adapter for AI short-term context assembly.
import type { InterviewCardRepository } from 'renderer/application/cards/InterviewCardRepository';
import type { InterviewCardSnapshot } from 'renderer/application/cards/InterviewCardSnapshot';
import type { InterviewReplayViewState } from 'renderer/application/types/InterviewReplayTypes';

/** 中文：一个正在运行的问答请求在上下文冻结时的只读正文。 */
export type ActiveReplayAnswerSnapshot = {
  /** 中文：请求所属会话。 */ sessionId: string;
  /** 中文：请求所属卡片。 */ cardId: string;
  /** 中文：当前请求的稳定身份。 */ requestId: string;
  /** 中文：控制器内的请求代数，防止请求编号重用。 */ generation: number;
  /** 中文：原控制器的内存身份，只用于同进程有效性比较。 */ controllerIdentity: object;
  /** 中文：当前请求已经收到的结构化正文。 */ rawText: string;
};

/** 中文：短期上下文读取边界，由应用装配层注入持久化和运行态快照。 */
export type ReplayContextSources = {
  /** 中文：读取当前卡片之前的持久化历史。 */
  readBefore: (
    /** 中文：请求所属的面试会话。 */
    sessionId: string,
    /** 中文：当前请求卡片边界。 */
    cardId: string,
    /** 中文：历史轮数上限。 */
    limit: number
  ) => Promise<InterviewCardSnapshot[]>;
  /** 中文：同步冻结该会话的运行中请求快照。 */
  captureActiveAnswers: (
    /** 中文：需要冻结运行态的面试会话。 */ sessionId: string
  ) => ActiveReplayAnswerSnapshot[];
  /** 中文：确认快照的请求仍为当前有效版本。 */
  isActiveAnswer: (
    /** 中文：需要验证身份的运行态快照。 */ snapshot: ActiveReplayAnswerSnapshot
  ) => boolean;
};

export class ReplayInterviewCardRepository implements InterviewCardRepository {
  private activeCardId: string | null = null;

  constructor(
    private readonly getViewState: () => InterviewReplayViewState,
    private readonly contextSources?: ReplayContextSources
  ) {}

  /** 中文：只取当前会话可见历史的问题，避免使用可能过期的答案。 */
  public getSafeBeforeForFallback(
    /** 中文：当前请求绑定的会话。 */
    sessionId: string,
    /** 中文：当前请求卡片，作为历史边界。 */
    cardId: string,
    /** 中文：最多返回的历史轮数。 */
    limit: number
  ): InterviewCardSnapshot[] {
    const view = this.getViewState();
    if (view.selectedSessionId !== sessionId || limit <= 0) return [];
    const cards = view.cards
      .filter(card => card.interviewId === sessionId)
      .sort((left, right) => left.createdAt - right.createdAt);
    const index = cards.findIndex(card => card.cardId === cardId);
    if (index < 0) return [];
    const active = new Map(
      (this.contextSources?.captureActiveAnswers(sessionId) ?? [])
        .filter(
          snapshot =>
            snapshot.sessionId === sessionId &&
            this.contextSources?.isActiveAnswer(snapshot)
        )
        .map(snapshot => [snapshot.cardId, snapshot])
    );
    return cards
      .slice(0, index)
      .filter(card => card.createdAt < cards[index].createdAt)
      .slice(-limit)
      .map(card => {
        const snapshot = active.get(card.cardId);
        const parsed =
          snapshot &&
          buildStructuredStreamDelta(
            snapshot.rawText,
            createInitialStructuredStreamSnapshot()
          )?.next;
        return {
          cardId: card.cardId,
          interviewId: sessionId,
          questionText: card.questionText,
          createdAt: card.createdAt,
          summary:
            parsed?.fieldStatus.summary === 'done' ? parsed.summary : undefined,
        };
      });
  }

  /** 中文：冻结运行态后读取持久化历史，按请求版本合并已完成摘要。 */
  public async getBeforeForContext(
    /** 中文：请求所属的面试会话。 */
    sessionId: string,
    /** 中文：当前请求卡片边界。 */
    cardId: string,
    /** 中文：历史轮数上限。 */
    limit: number
  ): Promise<InterviewCardSnapshot[]> {
    if (!this.contextSources) return this.getBefore(cardId, limit);
    const sources = this.contextSources;
    const active = new Map(
      sources
        .captureActiveAnswers(sessionId)
        .filter(item => item.sessionId === sessionId)
        .map(item => [item.cardId, { ...item }])
    );
    const cards = await sources.readBefore(sessionId, cardId, limit);
    return cards
      .filter(card => card.cardId !== cardId && card.interviewId === sessionId)
      .map(card => {
        const snapshot = active.get(card.cardId);
        if (!snapshot) return card;
        const parsed = sources.isActiveAnswer(snapshot)
          ? buildStructuredStreamDelta(
              snapshot.rawText,
              createInitialStructuredStreamSnapshot()
            )?.next
          : undefined;
        return {
          ...card,
          summary:
            parsed?.fieldStatus.summary === 'done' ? parsed.summary : undefined,
        };
      });
  }

  public getAll(): InterviewCardSnapshot[] {
    const cards = this.getViewState().cards;
    return [...cards].sort((left, right) => left.createdAt - right.createdAt);
  }

  public getById(cardId: string): InterviewCardSnapshot | undefined {
    return this.getViewState().cards.find(card => card.cardId === cardId);
  }

  public getBefore(cardId: string, limit: number): InterviewCardSnapshot[] {
    if (limit <= 0) {
      return [];
    }
    const all = this.getAll();
    const index = all.findIndex(card => card.cardId === cardId);
    if (index <= 0) {
      return [];
    }
    return all.slice(Math.max(index - limit, 0), index);
  }

  public getActiveCardId(): string | null {
    return this.activeCardId;
  }

  public setActiveCardId(cardId: string | null): void {
    this.activeCardId = cardId;
  }

  public removeCard(cardId: string): void {
    if (this.activeCardId === cardId) {
      this.activeCardId = null;
    }
  }
}
