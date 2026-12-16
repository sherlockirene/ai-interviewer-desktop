import { MAX_SHORT_TERM_MEMORY_TURNS } from 'lib/memory/memorySettingLimits';
// 中文：正式回放接口的独立内存数据适配器。
import {
  DEMO_SESSIONS,
  buildDemoSessions,
} from 'renderer/features/demoData/sessions';
import { materializeDemoReviewSession } from 'renderer/features/demoData/reviewDemoBuilder';
import {
  ENGLISH_REPLAY_REVIEW,
  ENGLISH_REPLAY_SESSION,
} from './fixtures/englishReplayFixture';
import type {
  InterviewCard,
  InterviewCardCreateInput,
  InterviewListQuery,
  InterviewSession,
  InterviewSessionCreateInput,
  ReplayCardDetail,
  ReplayCardListItem,
} from 'shared/interview-replay/types';
import { ACCEPTANCE_EXTERNAL_INPUTS } from './acceptanceEnvironment';
import type { FullApplicationAcceptanceScenario } from './fullApplicationAcceptanceScenarios';
const FIXTURE_NOW = ACCEPTANCE_EXTERNAL_INPUTS.now;
const DAY_MS = 24 * 60 * 60 * 1000;
type MemoryReplayStore = {
  sessions: Map<string, InterviewSession>;
  cards: Map<string, Map<string, InterviewCard>>;
};
export const createMemoryReplayStore = async (
  /** 中文：指定会话目录是否模拟真正的空数据结果。 */
  scenario: FullApplicationAcceptanceScenario,
  /** 仅用于 Full Application 的确定性演示资料语言。 */
  language: 'zh-CN' | 'en' = 'zh-CN'
): Promise<MemoryReplayStore> => {
  if (scenario === 'replay-empty') {
    return { sessions: new Map(), cards: new Map() };
  }

  const sourceSessions =
    language === 'en' ? [ENGLISH_REPLAY_SESSION] : DEMO_SESSIONS;
  const normalizedSources = sourceSessions.map((demo, index) => {
    const startedAt = FIXTURE_NOW - (index + 1) * DAY_MS;
    return {
      ...structuredClone(demo),
      session: {
        ...demo.session,
        startedAt,
        endedAt: startedAt + 52 * 60 * 1000,
      },
    };
  });
  const demos =
    language === 'en'
      ? [
          await materializeDemoReviewSession(
            normalizedSources[0]!,
            ENGLISH_REPLAY_REVIEW,
            FIXTURE_NOW,
            'en'
          ),
        ]
      : await buildDemoSessions(FIXTURE_NOW, normalizedSources);
  const sessions = new Map<string, InterviewSession>();
  const cards = new Map<string, Map<string, InterviewCard>>();

  for (const demo of demos) {
    const startedAt = demo.session.startedAt;
    const session: InterviewSession = {
      ...demo.session,
      description: demo.session.description ?? '',
      interviewer: demo.session.interviewer ?? '',
      endedAt: demo.session.endedAt ?? null,
      tags: demo.session.tags ?? [],
      metadata: demo.session.metadata ?? {},
    };
    sessions.set(session.id, session);
    cards.set(
      session.id,
      new Map(
        demo.cards.map(card => {
          const { createdAtOffsetMs, ...input } = card;
          const fullCard: InterviewCard = {
            ...input,
            ...(scenario === 'normal' && session.title.includes('[完整示例]')
              ? {
                  metadata: {
                    ...input.metadata,
                    contextUsage: {
                      interviewContext: true,
                      shortTermTurns: 2,
                      knowledgeChunks: 3,
                      details: {
                        shortTerm: [
                          {
                            question: '如何定位消息积压？',
                            answer: '先检查消费者组延迟和处理耗时。',
                          },
                          {
                            question: '如何避免重复消费？',
                            answer: '使用业务幂等键并检查提交位点。',
                          },
                        ],
                        knowledge: [
                          {
                            content:
                              '章节：系统设计 / 多机房容灾 / 目标设定\n#### 如何设定容灾目标？\n根据业务优先级明确 **RTO** 和 **RPO**，并定期演练。',
                            source: '多机房容灾手册.md',
                            score: 0.872,
                            contextExpanded: true,
                            pageNumber: 8,
                          },
                          {
                            content:
                              '章节：系统设计 / 多机房容灾 / 验证方案\n通过灰度流量验证切换和回滚。',
                            source: '多机房容灾手册.md',
                          },
                          {
                            content: '明确复制延迟和跨机房依赖。',
                            source: '数据复制方案.md',
                            score: 0.716,
                          },
                        ],
                      },
                      estimatedTokens: {
                        system: 160,
                        question: 35,
                        interview: 480,
                        shortTerm: 220,
                        knowledge: 360,
                      },
                    },
                  },
                }
              : {}),
            interviewId: session.id,
            createdAt: startedAt + createdAtOffsetMs,
          };
          return [fullCard.cardId, fullCard];
        })
      )
    );
  }

  if (scenario === 'mock-interview') {
    const id = 'storybook-mock-interview';
    sessions.set(id, {
      id, title: '模拟面试 · 后端开发', description: '', interviewer: '',
      startedAt: FIXTURE_NOW, endedAt: null, tags: [],
      metadata: {
        kind: 'mock', mockDifficulty: 'standard',
        interviewContext: {
          resume: { rawText: '四年后端开发，负责缓存和高并发系统。', extractedInfo: { name: '示例候选人', skills: ['Java', 'Redis', 'Kafka'] } },
          jobDescription: { rawText: '后端工程师，负责高并发服务与稳定性。', extractedInfo: { title: '后端开发工程师', skills: ['Redis', '消息队列'] } },
        },
      },
    });
    cards.set(id, new Map());
  }

  return { sessions, cards };
};

const filterSessions = (
  /** 中文：内存快照，用于 Story 中的只读与写入操作。 */
  store: MemoryReplayStore,
  /** 中文：与正式 IPC 一致的筛选、排序和分页条件。 */
  query?: InterviewListQuery
): InterviewSession[] => {
  const search = query?.query?.trim().toLocaleLowerCase();
  const sessions = [...store.sessions.values()]
    .filter(session =>
      search
        ? `${session.title} ${session.description}`
            .toLocaleLowerCase()
            .includes(search)
        : true
    )
    .filter(session =>
      query?.tags?.length
        ? query.tags.every(tag => session.tags.includes(tag))
        : true
    )
    .sort((left, right) =>
      query?.order === 'asc'
        ? left.startedAt - right.startedAt
        : right.startedAt - left.startedAt
    );
  const offset = Math.max(0, query?.offset ?? 0);
  return sessions.slice(offset, offset + (query?.limit ?? sessions.length));
};

const toCardDetail = (card: InterviewCard): ReplayCardDetail => ({
  cardId: card.cardId,
  interviewId: card.interviewId,
  summary: card.summary,
  keyPoints: card.keyPoints,
  explanation: card.explanation,
  reasoning: card.reasoning,
  metadata: card.metadata,
  inputImages: card.inputImages,
  finalTokenUsage: card.finalTokenUsage,
  provider: card.provider,
  model: card.model,
  performance: card.performance,
});

const toCardListItem = (card: InterviewCard): ReplayCardListItem => ({
  cardId: card.cardId,
  interviewId: card.interviewId,
  questionText: card.questionText,
  createdAt: card.createdAt,
  answerStatus: card.answerText ? 'done' : 'partial',
  metadata: card.metadata,
  inputImages: card.inputImages,
});

export const createReplayBridge = (
  /** 中文：由 Story 生命周期持有的内存数据存储。 */
  store: MemoryReplayStore,
  /** 中文：只让首次列表读取失败，使正式重试动作可展示恢复过程。 */
  scenario: FullApplicationAcceptanceScenario
) => ({
  listSessions: (() => {
    let shouldFailFirstListRead = scenario === 'replay-load-failed';
    return async (query?: InterviewListQuery) => {
      if (shouldFailFirstListRead) {
        shouldFailFirstListRead = false;
        throw new Error('storybook_replay_read_failed');
      }
      return filterSessions(store, query);
    };
  })(),
  countSessions: async (query?: InterviewListQuery) => {
    return filterSessions(store, {
      ...query,
      offset: 0,
      limit: Number.MAX_SAFE_INTEGER,
    }).length;
  },
  getSession: async (id: string) => store.sessions.get(id) ?? null,
  upsertSession: async (input: InterviewSessionCreateInput) => {
    const session: InterviewSession = {
      ...input,
      description: input.description ?? '',
      interviewer: input.interviewer ?? '',
      endedAt: input.endedAt ?? null,
      tags: input.tags ?? [],
      metadata: input.metadata ?? {},
    };
    store.sessions.set(session.id, session);
    if (!store.cards.has(session.id)) store.cards.set(session.id, new Map());
    return session;
  },
  updateSession: async (id: string, patch: Partial<InterviewSession>) => {
    const current = store.sessions.get(id);
    if (!current) return null;
    const updated = { ...current, ...patch };
    store.sessions.set(id, updated);
    return updated;
  },
  deleteSession: async (id: string) => {
    store.cards.delete(id);
    return store.sessions.delete(id);
  },
  listCards: async (interviewId: string) => [
    ...(store.cards.get(interviewId)?.values() ?? []),
  ],
  /** 中文：验收环境按当前卡片边界返回同会话历史。 */
  listContextCardsBefore: async (
    interviewId: string,
    cardId: string,
    limit: number
  ) => {
    const cards = [...(store.cards.get(interviewId)?.values() ?? [])].sort(
      (a, b) => a.createdAt - b.createdAt
    );
    const index = cards.findIndex(card => card.cardId === cardId);
    const count = Number.isFinite(limit)
      ? Math.min(MAX_SHORT_TERM_MEMORY_TURNS, Math.max(0, Math.floor(limit)))
      : 0;
    return index < 0 || count === 0
      ? []
      : cards
          .slice(Math.max(0, index - count), index)
          .map(card =>
            card.metadata?.answerStatus === 'partial'
              ? { ...card, summary: undefined }
              : card
          );
  },
  listCardsLite: async (
    interviewId: string,
    query?: { offset?: number; limit?: number; query?: string }
  ) => {
    const search = query?.query?.trim().toLocaleLowerCase();
    const cards = [...(store.cards.get(interviewId)?.values() ?? [])]
      .filter(card =>
        search ? card.questionText.toLocaleLowerCase().includes(search) : true
      )
      .sort((left, right) => right.createdAt - left.createdAt);
    const offset = Math.max(0, query?.offset ?? 0);
    return cards
      .slice(offset, offset + (query?.limit ?? cards.length))
      .map(toCardListItem);
  },
  getCardDetail: async (interviewId: string, cardId: string) => {
    const card = store.cards.get(interviewId)?.get(cardId);
    return card ? toCardDetail(card) : null;
  },
  cancelCardDetail: async () => undefined,
  upsertCard: async (input: InterviewCardCreateInput) => {
    const cards = store.cards.get(input.interviewId) ?? new Map();
    const card: InterviewCard = { ...input };
    cards.set(card.cardId, card);
    store.cards.set(input.interviewId, cards);
    return card;
  },
  updateCard: async (
    interviewId: string,
    cardId: string,
    patch: Partial<InterviewCard>
  ) => {
    const cards = store.cards.get(interviewId);
    const current = cards?.get(cardId);
    if (!cards || !current) return null;
    const updated = { ...current, ...patch };
    cards.set(cardId, updated);
    return updated;
  },
  deleteCard: async (interviewId: string, cardId: string) =>
    store.cards.get(interviewId)?.delete(cardId) ?? false,
  countCards: async (interviewId: string) =>
    store.cards.get(interviewId)?.size ?? 0,
});
