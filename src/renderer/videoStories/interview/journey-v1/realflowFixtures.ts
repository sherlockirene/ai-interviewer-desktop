// 真实流程 story 共享 fixture：问题/答案文案、卡片与 AI 轨道构造器。
// 供 InterviewOverlay.realflow 与 MainScreenRealFlow 两套合集复用，
// 保证宣传片与人工验收使用同一份视觉基准数据。
import type {
  CardViewModel,
  InterviewViewState,
} from 'renderer/application/types/InterviewApplicationTypes';

export const QUESTION = '如何保证缓存与数据库的一致性？';

export const ANSWER = {
  summary:
    '写路径采用「先更新数据库，再删除缓存」，配合过期兜底与延迟双删，把不一致窗口压到毫秒级。',
  keyPoints: [
    'Cache Aside：读走缓存，未命中回源数据库并回填',
    '写请求先落库再删缓存，避免并发写导致脏数据',
    '延迟双删 + 缓存过期时间，兜住极端并发下的旧值',
  ],
  explanation:
    '核心矛盾是「双写无法原子」，所以不追求强一致，而是收敛不一致窗口。读请求未命中时回源并回填；缓存统一设置过期时间作为最终兜底。对一致性要求更高的场景，可订阅 binlog 异步补偿删除。',
};

export const CARD_ID = 'card-realflow-1';

export const buildCard = (withAnswer: boolean): CardViewModel => ({
  cardId: CARD_ID,
  questionText: QUESTION,
  isActive: true,
  ...(withAnswer ? { answer: ANSWER, answerStatus: 'done' as const } : {}),
});

export const buildCards = (
  withAnswer: boolean
): InterviewViewState['cards'] => ({
  all: [buildCard(withAnswer)],
  activeCardId: CARD_ID,
  totalCount: 1,
  hasMore: false,
});

/** 完成态 AI 轨道：completed 状态复用。 */
export const COMPLETED_AI: InterviewViewState['ai'] = {
  status: 'completed',
  generation: 1,
  question: QUESTION,
  cardId: CARD_ID,
  answer: ANSWER,
  performance: {
    totalDurationMs: 3600,
    firstTokenLatencyMs: 480,
    streamDeltaCount: 42,
    streamFallbackOccurred: false,
  },
};

const STREAMING_PARTIAL = {
  summary: ANSWER.summary,
  keyPoints: ANSWER.keyPoints,
  explanation: ANSWER.explanation.slice(0, 40),
  fieldStatus: {
    summary: 'done',
    keyPoints: 'done',
    explanation: 'streaming',
  },
} as const;

/** 流式中 AI 轨道：summary/keyPoints 已完成，explanation 正在流出。 */
export const STREAMING_AI: InterviewViewState['ai'] = {
  status: 'streaming',
  generation: 1,
  question: QUESTION,
  cardId: CARD_ID,
  partialAnswer: STREAMING_PARTIAL,
  stream: {
    phase: 'streaming',
    partialAnswer: STREAMING_PARTIAL,
    deltaCount: 28,
    // firstDeltaAt 为相对毫秒（UI 渲染“首字延迟 Xms”）。
    firstDeltaAt: 480,
    lastDeltaAt: 1420,
  },
};
