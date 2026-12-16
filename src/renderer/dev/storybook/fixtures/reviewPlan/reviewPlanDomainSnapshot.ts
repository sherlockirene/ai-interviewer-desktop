// E02 复习计划「前/后」对照的两份 FSRS 领域快照：唯一差异是目标卡在“复习后”
// 完成今天的一次练习（自评掌握、记忆版本推进、下次到期排到未来）。两份快照都
// 交给真实 reviewPlanOverviewMapper 生成展示模型，可观察差异由真实调度逻辑算出。
// 计划规模按一整轮后端面试建模：10 张卡、3 个阶段、记忆状态覆盖 FSRS 四态、
// 四周真实练习历史；目标卡有 8 次记录，支持观察练习节奏与成长趋势。
import type { MapReviewPlanOverviewInput } from 'renderer/features/reviewPlan/model/reviewPlanOverviewMapper';
import type {
  CardMemoryState,
  CardReviewLog,
  DailyQueueSnapshot,
  PracticeAttempt,
  ReviewPlanCompleteness,
  ReviewPlanEvaluation,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { ONE_DAY_MS, STORY_NOW, STORY_PLAN_CREATED_AT } from './storyClock';
import { buildStoryReadyReview } from './storyReview';

const ONE_HOUR_MS = 3_600_000;

/** 本集叙事支点的目标卡：复习后从今日待办迁移为“今天已完成”。 */
export const WORKSPACE_TARGET_CARD_ID = 'card-cache-consistency';
const CARD_IDEMPOTENCY = 'card-idempotency';
const CARD_PROJECT = 'card-project-evidence';
const CARD_SELF_INTRO = 'card-self-intro';
const CARD_SLOW_QUERY = 'card-slow-query';
const CARD_OVERSELL = 'card-oversell';
const CARD_MQ = 'card-mq-reliability';
const CARD_TRADEOFF = 'card-tradeoff';
const CARD_DEGRADE = 'card-degrade';
const CARD_BEHAVIOR = 'card-behavior-conflict';

/** 目标卡标题，供断言与展示复用同一真相源。 */
export const WORKSPACE_TARGET_CARD_TITLE =
  '在高并发下如何保证缓存与数据库一致性？';

/** 计划内全部卡片的问题标题，来自卡片真相源；即一轮面试提问的复习子集。 */
export const WORKSPACE_CARD_TITLES: Readonly<Record<string, string>> = {
  [CARD_SELF_INTRO]: '用三分钟介绍你最有挑战的项目。',
  [CARD_PROJECT]: '如何证明这项优化由你推动？',
  [CARD_SLOW_QUERY]: '线上慢查询如何定位与优化？',
  [WORKSPACE_TARGET_CARD_ID]: WORKSPACE_TARGET_CARD_TITLE,
  [CARD_IDEMPOTENCY]: '重试机制如何避免重复执行？',
  [CARD_OVERSELL]: '高并发下如何避免超卖？',
  [CARD_MQ]: '消息队列如何保证消息不丢失？',
  [CARD_TRADEOFF]: '技术选型时如何做权衡与决策？',
  [CARD_DEGRADE]: '服务雪崩时如何降级与限流？',
  [CARD_BEHAVIOR]: '与同事技术分歧时如何推进决策？',
};

/** 计划卡入池顺序，与创建计划草稿的选中卡保持同一真相源。 */
export const WORKSPACE_PLAN_CARD_IDS: readonly string[] = [
  CARD_SELF_INTRO,
  CARD_PROJECT,
  CARD_SLOW_QUERY,
  WORKSPACE_TARGET_CARD_ID,
  CARD_IDEMPOTENCY,
  CARD_OVERSELL,
  CARD_MQ,
  CARD_TRADEOFF,
  CARD_DEGRADE,
  CARD_BEHAVIOR,
];

/** 每张卡入池时冻结的单卡复盘总分：既是计划卡基线，也是草稿候选分。 */
export const WORKSPACE_CARD_BASELINE_SCORES: Readonly<Record<string, number>> =
  {
    [CARD_SELF_INTRO]: 68,
    [CARD_PROJECT]: 55,
    [CARD_SLOW_QUERY]: 52,
    [WORKSPACE_TARGET_CARD_ID]: 62,
    [CARD_IDEMPOTENCY]: 58,
    [CARD_OVERSELL]: 66,
    [CARD_MQ]: 60,
    [CARD_TRADEOFF]: 63,
    [CARD_DEGRADE]: 57,
    [CARD_BEHAVIOR]: 64,
  };

const PLAN_ID = 'plan-backend';
const VERSION_ID = 'version-backend-1';

/** 各卡在计划版本内的阶段、优先级与入池原因。 */
const PLAN_CARD_FACTS: ReadonlyArray<{
  cardId: string;
  stageId: string;
  priority: 'high' | 'medium' | 'low';
  reason: string;
}> = [
  {
    cardId: CARD_SELF_INTRO,
    stageId: 'stage-1',
    priority: 'low',
    reason: '开场三分钟决定第一印象，需要稳定的结构化表达。',
  },
  {
    cardId: CARD_PROJECT,
    stageId: 'stage-1',
    priority: 'medium',
    reason: '补齐个人贡献与可核验结果。',
  },
  {
    cardId: CARD_SLOW_QUERY,
    stageId: 'stage-1',
    priority: 'high',
    reason: '两次复盘都暴露定位路径混乱，需要重建排查框架。',
  },
  {
    cardId: WORKSPACE_TARGET_CARD_ID,
    stageId: 'stage-2',
    priority: 'high',
    reason: '连续复习仍然吃力，需巩固补偿路径。',
  },
  {
    cardId: CARD_IDEMPOTENCY,
    stageId: 'stage-2',
    priority: 'high',
    reason: '幂等边界与人工补偿证据不足。',
  },
  {
    cardId: CARD_OVERSELL,
    stageId: 'stage-2',
    priority: 'medium',
    reason: '锁粒度与幂等设计的权衡表达不完整。',
  },
  {
    cardId: CARD_MQ,
    stageId: 'stage-2',
    priority: 'medium',
    reason: '消息可靠性只讲了确认机制，缺少落盘与对账。',
  },
  {
    cardId: CARD_TRADEOFF,
    stageId: 'stage-2',
    priority: 'low',
    reason: '选型结论缺少数字与业务代价支撑。',
  },
  {
    cardId: CARD_DEGRADE,
    stageId: 'stage-3',
    priority: 'medium',
    reason: '压力场景下的降级顺序讲不清楚。',
  },
  {
    cardId: CARD_BEHAVIOR,
    stageId: 'stage-3',
    priority: 'low',
    reason: '分歧推进的案例缺少结果与反思。',
  },
];

/** 当前选中的持久化计划版本。 */
const bundle: ReviewPlanVersionBundle = {
  plan: {
    id: PLAN_ID,
    status: 'active',
    currentVersionId: VERSION_ID,
    graphSchemaVersion: 1,
    createdAt: STORY_PLAN_CREATED_AT,
    updatedAt: STORY_NOW,
  },
  version: {
    id: VERSION_ID,
    planId: PLAN_ID,
    versionNumber: 1,
    title: '后端面试冲刺',
    goal: '四周内稳定讲清方案选择、异常边界与项目证据',
    rationale: '复盘发现失败窗口与补偿路径常被遗漏',
    durationDays: 28,
    dailyMinutes: 25,
    intensity: 'standard',
    successCriteria: [{ type: 'card_coverage', rate: 0.9 }],
    createdBy: 'ai',
    createdAt: STORY_PLAN_CREATED_AT,
  },
  stages: [
    {
      id: 'stage-1',
      planVersionId: VERSION_ID,
      order: 1,
      title: '结论先行',
      objective: '先讲清选择，再补背景与过程。',
      focusAreas: ['切题度', '清晰度'],
      successCriteria: [{ type: 'minimum_attempts', count: 2 }],
      kind: 'main',
    },
    {
      id: 'stage-2',
      planVersionId: VERSION_ID,
      order: 2,
      title: '证据与边界',
      objective: '为关键结论补齐数字、个人贡献和失败路径。',
      focusAreas: ['说服力', '完整度', '可靠性'],
      successCriteria: [
        { type: 'minimum_attempts', count: 3 },
        { type: 'ai_score_threshold', score: 75, minimumCoverage: 0.8 },
      ],
      kind: 'main',
    },
    {
      id: 'stage-3',
      planVersionId: VERSION_ID,
      order: 3,
      title: '整轮串联',
      objective: '按真实面试顺序串联作答，稳住行为面与压力问题。',
      focusAreas: ['稳定性', '完整度'],
      successCriteria: [{ type: 'minimum_attempts', count: 2 }],
      kind: 'main',
    },
  ],
  cards: PLAN_CARD_FACTS.map(fact => ({
    planVersionId: VERSION_ID,
    stageId: fact.stageId,
    cardId: fact.cardId,
    priority: fact.priority,
    reason: fact.reason,
    source: 'existing_card',
    baselineScore: WORKSPACE_CARD_BASELINE_SCORES[fact.cardId],
  })),
  newCardIntents: [],
};

/** 与快照无关、两份共享的确定性完整度。 */
const completeness: ReviewPlanCompleteness = {
  percentage: 100,
  level: 'complete',
  missingLabels: [],
  hasCriticalMissing: false,
};

/** 除目标卡外两份共享的记忆状态；mq / degrade / behavior 尚无状态即“新卡”。 */
const sharedMemoryStates: CardMemoryState[] = [
  {
    cardId: CARD_IDEMPOTENCY,
    state: 'review',
    dueAt: STORY_NOW + 3 * ONE_DAY_MS,
    stability: 6,
    difficulty: 5,
    elapsedDays: 2,
    scheduledDays: 5,
    learningSteps: 0,
    repetitions: 3,
    lapses: 1,
    lastReviewedAt: STORY_NOW - 2 * ONE_DAY_MS,
    schedulerVersion: 'fsrs-v1',
    version: 3,
  },
  {
    cardId: CARD_PROJECT,
    state: 'learning',
    dueAt: STORY_NOW,
    stability: 2,
    difficulty: 6,
    elapsedDays: 0,
    scheduledDays: 1,
    learningSteps: 1,
    repetitions: 1,
    lapses: 0,
    schedulerVersion: 'fsrs-v1',
    version: 1,
  },
  {
    cardId: CARD_OVERSELL,
    state: 'review',
    // 上次练习在前一天、排期为 3 天，因此下次到期应落在当前时间后 2 天。
    dueAt: STORY_NOW + 2 * ONE_DAY_MS,
    stability: 5,
    difficulty: 5,
    elapsedDays: 1,
    scheduledDays: 3,
    learningSteps: 0,
    repetitions: 2,
    lapses: 0,
    lastReviewedAt: STORY_NOW - ONE_DAY_MS,
    schedulerVersion: 'fsrs-v1',
    version: 2,
  },
  {
    cardId: CARD_SLOW_QUERY,
    state: 'relearning',
    dueAt: STORY_NOW - 3 * ONE_HOUR_MS,
    stability: 1.2,
    difficulty: 8,
    elapsedDays: 1,
    scheduledDays: 1,
    learningSteps: 1,
    repetitions: 4,
    lapses: 2,
    lastReviewedAt: STORY_NOW - ONE_DAY_MS,
    schedulerVersion: 'fsrs-v1',
    version: 4,
  },
  {
    cardId: CARD_SELF_INTRO,
    state: 'review',
    dueAt: STORY_NOW + 4 * ONE_DAY_MS,
    stability: 9,
    difficulty: 4,
    elapsedDays: 4,
    scheduledDays: 8,
    learningSteps: 0,
    repetitions: 3,
    lapses: 0,
    lastReviewedAt: STORY_NOW - 4 * ONE_DAY_MS,
    schedulerVersion: 'fsrs-v1',
    version: 3,
  },
  {
    cardId: CARD_TRADEOFF,
    state: 'review',
    dueAt: STORY_NOW + 6 * ONE_DAY_MS,
    stability: 11,
    difficulty: 4,
    elapsedDays: 5,
    scheduledDays: 11,
    learningSteps: 0,
    repetitions: 2,
    lapses: 0,
    lastReviewedAt: STORY_NOW - 5 * ONE_DAY_MS,
    schedulerVersion: 'fsrs-v1',
    version: 2,
  },
];

/** 目标卡复习前的记忆状态：8 次练习后处于巩固阶段、今天到期。 */
const targetMemoryBefore: CardMemoryState = {
  cardId: WORKSPACE_TARGET_CARD_ID,
  state: 'review',
  dueAt: STORY_NOW,
  stability: 4.8,
  difficulty: 5.4,
  elapsedDays: 2,
  scheduledDays: 2,
  learningSteps: 0,
  repetitions: 8,
  lapses: 2,
  lastReviewedAt: STORY_NOW - 2 * ONE_DAY_MS,
  schedulerVersion: 'fsrs-v1',
  version: 8,
};

/** 目标卡复习后的记忆状态：完成第 9 次练习，下次复习排到 3 天后。 */
const targetMemoryAfter: CardMemoryState = {
  ...targetMemoryBefore,
  state: 'review',
  dueAt: STORY_NOW + 3 * ONE_DAY_MS,
  stability: 7.2,
  scheduledDays: 3,
  learningSteps: 0,
  repetitions: 9,
  lastReviewedAt: STORY_NOW,
  version: 9,
};

/** 两份共享的当日队列；目标卡队列项记忆版本停留在 1。 */
const queue: DailyQueueSnapshot = {
  id: 'queue-backend-20260730',
  queueDate: '2026-07-30',
  generatedAt: STORY_NOW - 30 * 60 * 1_000,
  ruleVersion: 'review-queue-v1',
  candidateCount: 4,
  deferredCount: 0,
  items: [
    {
      id: 'queue-cache',
      queueDate: '2026-07-30',
      cardId: WORKSPACE_TARGET_CARD_ID,
      planIds: [PLAN_ID],
      stageIds: ['stage-2'],
      reasonCodes: ['due'],
      availability: 'ready',
      availableAt: STORY_NOW,
      rank: 1,
      estimatedMinutes: 5,
      memoryVersion: 8,
      ruleVersion: 'review-queue-v1',
    },
    {
      id: 'queue-slow-query',
      queueDate: '2026-07-30',
      cardId: CARD_SLOW_QUERY,
      planIds: [PLAN_ID],
      stageIds: ['stage-1'],
      reasonCodes: ['overdue'],
      availability: 'ready',
      availableAt: STORY_NOW - 3 * ONE_HOUR_MS,
      rank: 2,
      estimatedMinutes: 4,
      memoryVersion: 4,
      ruleVersion: 'review-queue-v1',
    },
    {
      id: 'queue-project',
      queueDate: '2026-07-30',
      cardId: CARD_PROJECT,
      planIds: [PLAN_ID],
      stageIds: ['stage-1'],
      reasonCodes: ['due'],
      availability: 'ready',
      availableAt: STORY_NOW,
      rank: 3,
      estimatedMinutes: 4,
      memoryVersion: 1,
      ruleVersion: 'review-queue-v1',
    },
    {
      id: 'queue-idempotency',
      queueDate: '2026-07-30',
      cardId: CARD_IDEMPOTENCY,
      planIds: [PLAN_ID],
      stageIds: ['stage-2'],
      reasonCodes: ['near_due'],
      availability: 'later',
      availableAt: STORY_NOW + 90 * 60 * 1_000,
      rank: 4,
      estimatedMinutes: 4,
      memoryVersion: 3,
      ruleVersion: 'review-queue-v1',
    },
  ],
};

/** 构造一条已完成的正式复习记录。 */
const buildCompletedAttempt = (input: {
  id: string;
  cardId: string;
  selfRating: PracticeAttempt['selfRating'];
  completedAt: number;
  reviewArtifactId: string;
}): PracticeAttempt => ({
  id: input.id,
  cardId: input.cardId,
  planId: PLAN_ID,
  answerText: '围绕题目先给结论，再补证据、边界与失败恢复的完整回答。',
  audioBindings: [],
  cardSnapshot: {
    cardId: input.cardId,
    contentVersion: 1,
    questionText: WORKSPACE_CARD_TITLES[input.cardId] ?? '题目内容暂不可用',
    capturedAt: input.completedAt - 1_000,
  },
  status: 'completed',
  selfRating: input.selfRating,
  aiReviewArtifactId: input.reviewArtifactId,
  startedAt: input.completedAt - 100_000,
  completedAt: input.completedAt,
});

/** 计划创建以来四周的练习事实：id、卡片、自评、完成时刻与 AI 总分。 */
const PRIOR_ATTEMPT_FACTS: ReadonlyArray<{
  id: string;
  cardId: string;
  selfRating: PracticeAttempt['selfRating'];
  completedAt: number;
  score: number;
}> = [
  {
    id: 'attempt-cache-first',
    cardId: WORKSPACE_TARGET_CARD_ID,
    selfRating: 'again',
    completedAt: STORY_NOW - 27 * ONE_DAY_MS,
    score: 45,
  },
  {
    id: 'attempt-cache-second',
    cardId: WORKSPACE_TARGET_CARD_ID,
    selfRating: 'hard',
    completedAt: STORY_NOW - 24 * ONE_DAY_MS,
    score: 50,
  },
  {
    id: 'attempt-cache-third',
    cardId: WORKSPACE_TARGET_CARD_ID,
    selfRating: 'again',
    completedAt: STORY_NOW - 20 * ONE_DAY_MS,
    score: 45,
  },
  {
    id: 'attempt-cache-fourth',
    cardId: WORKSPACE_TARGET_CARD_ID,
    selfRating: 'hard',
    completedAt: STORY_NOW - 17 * ONE_DAY_MS,
    score: 55,
  },
  {
    id: 'attempt-cache-fifth',
    cardId: WORKSPACE_TARGET_CARD_ID,
    selfRating: 'hard',
    completedAt: STORY_NOW - 13 * ONE_DAY_MS,
    score: 60,
  },
  {
    id: 'attempt-cache-sixth',
    cardId: WORKSPACE_TARGET_CARD_ID,
    selfRating: 'good',
    completedAt: STORY_NOW - 10 * ONE_DAY_MS,
    score: 65,
  },
  {
    id: 'attempt-project-first',
    cardId: CARD_PROJECT,
    selfRating: 'hard',
    completedAt: STORY_NOW - 6 * ONE_DAY_MS,
    score: 55,
  },
  {
    id: 'attempt-cache-seventh',
    cardId: WORKSPACE_TARGET_CARD_ID,
    selfRating: 'hard',
    completedAt: STORY_NOW - 6 * ONE_DAY_MS + 3 * ONE_HOUR_MS,
    score: 60,
  },
  {
    id: 'attempt-idempotency-first',
    cardId: CARD_IDEMPOTENCY,
    selfRating: 'hard',
    completedAt: STORY_NOW - 5 * ONE_DAY_MS,
    score: 60,
  },
  {
    id: 'attempt-selfintro-first',
    cardId: CARD_SELF_INTRO,
    selfRating: 'good',
    completedAt: STORY_NOW - 4 * ONE_DAY_MS,
    score: 65,
  },
  {
    id: 'attempt-project-second',
    cardId: CARD_PROJECT,
    selfRating: 'good',
    completedAt: STORY_NOW - 3 * ONE_DAY_MS,
    score: 70,
  },
  {
    id: 'attempt-cache-history',
    cardId: WORKSPACE_TARGET_CARD_ID,
    selfRating: 'good',
    completedAt: STORY_NOW - 2 * ONE_DAY_MS,
    score: 75,
  },
  {
    id: 'attempt-idempotency-second',
    cardId: CARD_IDEMPOTENCY,
    selfRating: 'good',
    completedAt: STORY_NOW - 2 * ONE_DAY_MS + 6 * ONE_HOUR_MS,
    score: 75,
  },
  {
    id: 'attempt-oversell-first',
    cardId: CARD_OVERSELL,
    selfRating: 'good',
    completedAt: STORY_NOW - ONE_DAY_MS,
    score: 70,
  },
];

/** 两份共享的历史练习：四周内 14 次完成，为总览和单卡趋势提供数据。 */
const priorAttempts: PracticeAttempt[] = PRIOR_ATTEMPT_FACTS.map(fact =>
  buildCompletedAttempt({
    id: fact.id,
    cardId: fact.cardId,
    selfRating: fact.selfRating,
    completedAt: fact.completedAt,
    reviewArtifactId: `review-${fact.id}`,
  })
);

/** 复习后新增的目标卡今日练习。 */
const targetAttemptToday: PracticeAttempt = buildCompletedAttempt({
  id: 'attempt-cache-today',
  cardId: WORKSPACE_TARGET_CARD_ID,
  selfRating: 'good',
  completedAt: STORY_NOW,
  reviewArtifactId: 'review-cache-today',
});

/** 两份共享的历史复盘产物：每次完成练习都有真实 AI 总分。 */
const priorReviews = Object.fromEntries(
  PRIOR_ATTEMPT_FACTS.map(fact => [
    fact.id,
    buildStoryReadyReview({
      score: fact.score,
      generatedAt: fact.completedAt,
      inputHash: fact.id,
    }),
  ])
);

/** 复习后目标卡今日练习的复盘产物。 */
const targetReviewToday = buildStoryReadyReview({
  score: 80,
  generatedAt: STORY_NOW,
  inputHash: 'cache-today',
});

/** 目标卡第 9 次练习的 FSRS 状态迁移日志：巩固中继续巩固，版本 8 → 9。 */
const targetReviewLogToday: CardReviewLog = {
  id: 'review-log-cache-today',
  cardId: WORKSPACE_TARGET_CARD_ID,
  attemptId: 'attempt-cache-today',
  rating: 'good',
  reviewedAt: STORY_NOW,
  stateBefore: targetMemoryBefore,
  stateAfter: targetMemoryAfter,
  schedulerVersion: 'fsrs-v1',
};

/** 最近一次历史练习的 FSRS 迁移；总览四张调度图表需要与现有 Attempt 对齐。 */
const oversellAttempt = priorAttempts.find(
  attempt => attempt.id === 'attempt-oversell-first'
);
const oversellMemoryAfter = sharedMemoryStates.find(
  state => state.cardId === CARD_OVERSELL
);
const oversellCompletedAt = oversellAttempt?.completedAt;
if (
  !oversellAttempt ||
  !oversellMemoryAfter ||
  oversellCompletedAt === undefined
) {
  throw new Error('E02 oversell review fixture is incomplete');
}
const priorReviewLog: CardReviewLog = {
  id: 'review-log-oversell-first',
  cardId: CARD_OVERSELL,
  attemptId: oversellAttempt.id,
  rating: 'good',
  reviewedAt: oversellCompletedAt,
  stateBefore: {
    ...oversellMemoryAfter,
    state: 'learning',
    dueAt: oversellCompletedAt,
    stability: 2.4,
    difficulty: 5.8,
    elapsedDays: 1,
    scheduledDays: 1,
    learningSteps: 1,
    repetitions: 1,
    lastReviewedAt: oversellCompletedAt - ONE_DAY_MS,
    version: 1,
  },
  stateAfter: oversellMemoryAfter,
  schedulerVersion: 'fsrs-v1',
};

/** 两份共享的最近一次已持久化评估，供总览诊断区渲染。 */
const evaluation: ReviewPlanEvaluation = {
  id: 'evaluation-backend-1',
  planId: PLAN_ID,
  planVersionId: VERSION_ID,
  windowStartAt: STORY_PLAN_CREATED_AT,
  windowEndAt: STORY_NOW,
  evaluatedAttemptIds: PRIOR_ATTEMPT_FACTS.map(fact => fact.id),
  diagnoses: [
    {
      id: 'diagnosis-cache-difficulty',
      kind: 'progress_checkpoint',
      title: '缓存一致性回答稳步提升',
      detail:
        '近四周 AI 评分从 45 提升至 75 分；冲突处理与回切验证仍可继续巩固。',
      source: 'aggregate',
      tone: 'stable',
      evidence: [
        { kind: 'card', cardId: WORKSPACE_TARGET_CARD_ID },
        { kind: 'practice_attempt', attemptId: 'attempt-cache-history' },
      ],
    },
    {
      id: 'diagnosis-score-trend',
      kind: 'progress_checkpoint',
      title: 'AI 评分整体回升',
      detail: '近四周 AI 总分从 45 提升到 75，方案边界与证据描述更完整。',
      source: 'aggregate',
      tone: 'stable',
      evidence: [{ kind: 'metric', metricId: 'ai-score-trend-28d', value: 30 }],
    },
    {
      id: 'diagnosis-pace',
      kind: 'progress_checkpoint',
      title: '训练节奏可保持',
      detail: '近 7 天到期完成率稳定，暂时不需要提高每日负担。',
      source: 'scheduler',
      tone: 'watch',
      evidence: [{ kind: 'metric', metricId: 'due-completion-7d', value: 85 }],
    },
  ],
  triggerMode: 'automatic',
  triggerReasons: [],
  aiStatus: 'ready',
  aiArtifactId: 'artifact-review-plan-evaluation-1',
  inputFingerprint: 'evaluation-input-backend-v1',
  createdAt: STORY_NOW,
};

/** 复习前的总览映射输入：目标卡仍在今日待办。 */
export const reviewPlanOverviewBeforeInput: MapReviewPlanOverviewInput = {
  bundle,
  availableBundles: [bundle],
  completeness,
  cardTitles: WORKSPACE_CARD_TITLES,
  evaluation,
  queue,
  memoryStates: [targetMemoryBefore, ...sharedMemoryStates],
  attempts: priorAttempts,
  reviewsByAttemptId: priorReviews,
  reviewLogs: [priorReviewLog],
  now: STORY_NOW,
};

/** 复习后的总览映射输入：目标卡今日完成，记忆版本推进、下次到期后移。 */
export const reviewPlanOverviewAfterInput: MapReviewPlanOverviewInput = {
  ...reviewPlanOverviewBeforeInput,
  memoryStates: [targetMemoryAfter, ...sharedMemoryStates],
  attempts: [...priorAttempts, targetAttemptToday],
  reviewsByAttemptId: {
    ...priorReviews,
    'attempt-cache-today': targetReviewToday,
  },
  reviewLogs: [priorReviewLog, targetReviewLogToday],
  freshAttemptId: 'attempt-cache-today',
};
