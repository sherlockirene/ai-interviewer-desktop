import { mapReviewPlanDiagnosesToDisplay } from 'renderer/features/reviewPlan/model/reviewPlanDiagnosisDisplayMapper';
import type {
  ReviewPlanOverviewDisplayModel,
  ReviewPlanStageDisplayModel,
} from 'renderer/features/reviewPlan/model/reviewPlanDisplayModels';
// 复习总览正常态使用的完整生产形状 fixture。
import {
  type PracticeAttempt,
  type ReviewPlanEvaluation,
  type ReviewPlanStage,
  type StageRuleEvaluation,
  calculateReviewPlanProgress,
} from 'shared/review-plan/types';

/** 视频基线固定时间，保证任意机器、任意日期编译结果一致。 */
const STORY_NOW = Date.UTC(2026, 6, 30, 8, 0, 0);
const STORY_COMPLETED_DUE_AT = STORY_NOW + 26 * 60 * 60 * 1_000;
const storyCompletedDue = new Date(STORY_COMPLETED_DUE_AT);
const STORY_COMPLETED_DUE_LABEL = `${storyCompletedDue.getMonth() + 1} 月 ${storyCompletedDue.getDate()} 日 ${String(
  storyCompletedDue.getHours()
).padStart(2, '0')}:${String(storyCompletedDue.getMinutes()).padStart(2, '0')}`;

/** 正常态使用的真实计划阶段。 */
export const reviewPlanStagesFixture: ReviewPlanStage[] = [
  {
    id: 'stage-1',
    planVersionId: 'version-backend-2',
    order: 1,
    title: '结论先行',
    objective: '先讲清选择，再补背景与过程。',
    focusAreas: ['切题度', '清晰度'],
    successCriteria: [
      { type: 'minimum_attempts', count: 3 },
      { type: 'rating_streak', rating: 'good', count: 2 },
      { type: 'card_coverage', rate: 0.8 },
    ],
    kind: 'main',
  },
  {
    id: 'stage-2',
    planVersionId: 'version-backend-2',
    order: 2,
    title: '证据与边界',
    objective: '为关键结论补齐数字、个人贡献和失败路径。',
    focusAreas: ['说服力', '完整度', '可靠性'],
    successCriteria: [
      { type: 'minimum_attempts', count: 5 },
      { type: 'rating_streak', rating: 'good', count: 2 },
      { type: 'ai_score_threshold', score: 75, minimumCoverage: 0.8 },
      { type: 'due_completion_rate', rate: 0.85 },
      { type: 'card_coverage', rate: 0.9 },
    ],
    kind: 'main',
  },
  {
    id: 'stage-3',
    planVersionId: 'version-backend-2',
    order: 3,
    title: '连续追问',
    objective: '在多轮深挖中保持口径一致并说明取舍。',
    focusAreas: ['可靠性', '完整度'],
    successCriteria: [
      { type: 'minimum_attempts', count: 4 },
      { type: 'rating_streak', rating: 'good', count: 3 },
      { type: 'ai_score_threshold', score: 80, minimumCoverage: 0.8 },
    ],
    kind: 'main',
  },
];

const SATISFIED_RULE_COUNTS: Record<string, number> = {
  'stage-1': 3,
  'stage-2': 2,
  'stage-3': 0,
};

/** 与正常态练习结果对应的最新成功规则计算结果。 */
export const reviewPlanRuleEvaluationsFixture: StageRuleEvaluation[] =
  reviewPlanStagesFixture.flatMap(stage =>
    stage.successCriteria.map((_rule, ruleIndex) => ({
      stageId: stage.id,
      ruleIndex,
      satisfied: ruleIndex < (SATISFIED_RULE_COUNTS[stage.id] ?? 0),
      currentValue: ruleIndex < (SATISFIED_RULE_COUNTS[stage.id] ?? 0) ? 1 : 0,
      targetValue: 1,
      explanation:
        ruleIndex < (SATISFIED_RULE_COUNTS[stage.id] ?? 0)
          ? '当前条件已达成'
          : '当前条件尚未达成',
      evidenceAttemptIds:
        ruleIndex < (SATISFIED_RULE_COUNTS[stage.id] ?? 0)
          ? [`attempt-${stage.id}-${ruleIndex}`]
          : [],
      evaluatedAt: 1_769_097_600_000,
    }))
  );

/** 由共享算法计算，供总进度、当前阶段和阶段卡片共同消费。 */
export const reviewPlanProgressFixture = calculateReviewPlanProgress({
  planVersionId: 'version-backend-2',
  stages: reviewPlanStagesFixture,
  ruleEvaluations: reviewPlanRuleEvaluationsFixture,
  evaluatedAt: 1_769_097_600_000,
});

/** 根据稳定阶段标识读取 Story 对应的领域阶段。 */
const getFixtureStage = (
  /** 需要读取的阶段标识。 */ stageId: string
): ReviewPlanStage => {
  const stage = reviewPlanStagesFixture.find(item => item.id === stageId);
  if (!stage) throw new Error(`Missing review plan stage fixture: ${stageId}`);
  return stage;
};

const currentStage = reviewPlanProgressFixture.currentStageId
  ? getFixtureStage(reviewPlanProgressFixture.currentStageId)
  : undefined;

/** Ready Story 中每个阶段可直接渲染的生产级卡片归属。 */
const STAGE_CARDS: Record<
  string,
  NonNullable<ReviewPlanStageDisplayModel['cards']>
> = {
  'stage-1': [
    {
      cardId: 'card-conclusion',
      title: '如何先给出清晰结论？',
      priority: 'high',
      priorityLabel: '高优先级',
      reason: '多次回答先铺背景，主结论出现过晚。',
      state: 'completed',
    },
    {
      cardId: 'card-choice',
      title: '如何用一句话说明方案选择？',
      priority: 'medium',
      priorityLabel: '中优先级',
      reason: '训练先结论、后依据的稳定表达顺序。',
      state: 'completed',
    },
  ],
  'stage-2': [
    {
      cardId: 'card-cache-consistency',
      title: '如何保证缓存与数据库一致性？',
      priority: 'high',
      priorityLabel: '高优先级',
      reason: '连续两次遗漏补偿失败后的兜底路径。',
      state: 'active',
    },
    {
      cardId: 'card-idempotency',
      title: '重试机制如何避免重复执行？',
      priority: 'high',
      priorityLabel: '高优先级',
      reason: '幂等边界和人工补偿是当前主要证据缺口。',
      state: 'active',
    },
    {
      cardId: 'card-project-evidence',
      title: '如何证明这项优化由你推动？',
      priority: 'medium',
      priorityLabel: '中优先级',
      reason: '补齐个人贡献与可核验结果。',
      state: 'active',
    },
    {
      cardId: 'card-failure-window',
      title: '如何补齐证据与失败边界？',
      priority: 'medium',
      priorityLabel: '中优先级',
      reason: '把异常边界从概念说明推进到操作方案。',
      state: 'active',
    },
  ],
  'stage-3': [
    {
      cardId: 'card-followup-1',
      title: '如果补偿任务也失败怎么办？',
      priority: 'high',
      priorityLabel: '高优先级',
      reason: '用于验证连续追问下的口径一致性。',
      state: 'locked',
    },
    {
      cardId: 'card-followup-2',
      title: '如何证明方案没有制造新瓶颈？',
      priority: 'medium',
      priorityLabel: '中优先级',
      reason: '用于验证取舍与监控闭环。',
      state: 'locked',
    },
  ],
};

/** Ready Story 中各阶段的进入条件。 */
const STAGE_ENTRY_LABELS: Record<string, string> = {
  'stage-1': '计划创建后立即进入。',
  'stage-2': '第 1 阶段全部条件已达成。',
  'stage-3': '等待第 2 阶段全部条件达成后解锁。',
};

/** 正常态诊断使用的可持久化计划评估产物。 */
export const reviewPlanEvaluationFixture: ReviewPlanEvaluation = {
  id: 'evaluation-backend-1',
  planId: 'plan-backend',
  planVersionId: 'version-backend-2',
  windowStartAt: 1_768_320_000_000,
  windowEndAt: 1_769_097_600_000,
  evaluatedAttemptIds: [
    'attempt-1',
    'attempt-2',
    'attempt-3',
    'attempt-4',
    'attempt-5',
    'attempt-cache-1',
    'attempt-cache-2',
    'attempt-idempotency-1',
    'attempt-idempotency-2',
  ],
  diagnoses: [
    {
      id: 'diagnosis-evidence',
      kind: 'ai_insight',
      title: '项目证据正在变得稳定',
      detail: '最近三次练习都能说明个人贡献，但量化结果仍有一次遗漏。',
      source: 'ai',
      tone: 'stable',
      evidence: [
        { kind: 'practice_attempt', attemptId: 'attempt-3' },
        { kind: 'practice_attempt', attemptId: 'attempt-4' },
        { kind: 'practice_attempt', attemptId: 'attempt-5' },
      ],
    },
    {
      id: 'repeated-difficulty:card-cache-consistency',
      kind: 'repeated_difficulty',
      title: '这张卡连续复习仍然吃力',
      detail: '最近两次正式复习都选择了“重来”或“困难”。',
      source: 'aggregate',
      tone: 'focus',
      evidence: [
        { kind: 'card', cardId: 'card-cache-consistency' },
        { kind: 'practice_attempt', attemptId: 'attempt-cache-1' },
        { kind: 'practice_attempt', attemptId: 'attempt-cache-2' },
      ],
    },
    {
      id: 'repeated-difficulty:card-idempotency',
      kind: 'repeated_difficulty',
      title: '这张卡连续复习仍然吃力',
      detail: '最近两次正式复习都选择了“重来”或“困难”。',
      source: 'aggregate',
      tone: 'focus',
      evidence: [
        { kind: 'card', cardId: 'card-idempotency' },
        { kind: 'practice_attempt', attemptId: 'attempt-idempotency-1' },
        { kind: 'practice_attempt', attemptId: 'attempt-idempotency-2' },
      ],
    },
    {
      id: 'diagnosis-pace',
      kind: 'progress_checkpoint',
      title: '训练节奏可保持',
      detail: '近 14 天到期完成率为 86%，暂时不需要提高每日负担。',
      source: 'scheduler',
      tone: 'watch',
      evidence: [{ kind: 'metric', metricId: 'due-completion-14d', value: 86 }],
    },
  ],
  triggerMode: 'automatic',
  triggerReasons: [
    {
      code: 'progress_checkpoint',
      tone: 'stable',
      evidence: [
        { kind: 'metric', metricId: 'completed_attempt_count', value: 5 },
      ],
    },
  ],
  aiStatus: 'ready',
  aiArtifactId: 'artifact-review-plan-evaluation-1',
  inputFingerprint: 'evaluation-input-backend-v2-attempt-5',
  createdAt: 1_769_097_600_000,
};

/** 正常态诊断引用的真实逐卡练习证据。 */
const reviewPlanDiagnosisAttemptsFixture: PracticeAttempt[] = [
  {
    id: 'attempt-cache-1',
    cardId: 'card-cache-consistency',
    planId: 'plan-backend',
    audioBindings: [],
    selfRating: 'hard',
    cardSnapshot: {
      cardId: 'card-cache-consistency',
      contentVersion: 1,
      questionText: '如何保证缓存与数据库一致性？',
      capturedAt: STORY_NOW - 4_000,
    },
    status: 'completed',
    startedAt: STORY_NOW - 4_100,
    completedAt: STORY_NOW - 4_000,
  },
  {
    id: 'attempt-cache-2',
    cardId: 'card-cache-consistency',
    planId: 'plan-backend',
    audioBindings: [],
    selfRating: 'again',
    cardSnapshot: {
      cardId: 'card-cache-consistency',
      contentVersion: 1,
      questionText: '如何保证缓存与数据库一致性？',
      capturedAt: STORY_NOW - 3_000,
    },
    status: 'completed',
    startedAt: STORY_NOW - 3_100,
    completedAt: STORY_NOW - 3_000,
  },
  {
    id: 'attempt-idempotency-1',
    cardId: 'card-idempotency',
    planId: 'plan-backend',
    audioBindings: [],
    selfRating: 'again',
    cardSnapshot: {
      cardId: 'card-idempotency',
      contentVersion: 1,
      questionText: '重试机制如何避免重复执行？',
      capturedAt: STORY_NOW - 2_000,
    },
    status: 'completed',
    startedAt: STORY_NOW - 2_100,
    completedAt: STORY_NOW - 2_000,
  },
  {
    id: 'attempt-idempotency-2',
    cardId: 'card-idempotency',
    planId: 'plan-backend',
    audioBindings: [],
    selfRating: 'hard',
    cardSnapshot: {
      cardId: 'card-idempotency',
      contentVersion: 1,
      questionText: '重试机制如何避免重复执行？',
      capturedAt: STORY_NOW - 1_000,
    },
    status: 'completed',
    startedAt: STORY_NOW - 1_100,
    completedAt: STORY_NOW - 1_000,
  },
];

/** 同时覆盖聚合报告、AI 诊断、FSRS 排期和今日行动的正常态数据。 */
export const reviewPlanOverviewReadyFixture: ReviewPlanOverviewDisplayModel = {
  status: 'ready',
  plan: {
    id: 'plan-backend',
    title: '后端面试冲刺',
    goal: '四周内稳定讲清方案选择、异常边界与项目证据',
    statusLabel: '进行中',
    status: 'active',
    intensityLabel: '标准强度 · 每日约 25 分钟',
    currentStageLabel: currentStage
      ? `第 ${currentStage.order} 阶段 · ${currentStage.title}`
      : '全部阶段已完成',
    scheduleWindow: {
      rangeLabel: '7 月 8 日—8 月 4 日',
      durationDays: 28,
      remainingDays: 12,
      remainingLabel: '剩余 12 天',
      dailyBudgetLabel: '每日 25 分钟',
      cardCountLabel: '21 张卡片',
      cardCount: 21,
    },
  },
  completeness: {
    status: 'available',
    percentage: 100,
    level: 'complete',
    missingLabels: [],
  },
  availablePlans: [
    {
      id: 'plan-backend',
      title: '后端面试冲刺',
      status: 'active',
      statusLabel: '进行中',
    },
    {
      id: 'plan-expression',
      title: '项目表达强化',
      status: 'paused',
      statusLabel: '已暂停',
    },
    {
      id: 'plan-system',
      title: '系统设计补强',
      status: 'generating',
      statusLabel: '生成中',
    },
  ],
  completionDelta: {
    cardTitle: '如何保证缓存与数据库一致性？',
    selfRating: 'good',
    selfRatingLabel: '掌握',
    aiScoreLabel: 'AI 评分 78',
    aiScore: 78,
    baselineScore: 64,
    scoreDelta: 14,
    scoreDimensions: [
      { id: 'relevance', score: 80 },
      { id: 'reliability', score: 80 },
      { id: 'coverage', score: 80 },
      { id: 'substantiation', score: 75 },
      { id: 'clarity', score: 75 },
    ],
    practiceMode: 'scheduled',
    completedAtLabel: '7 月 23 日 10:20',
    completedAtTimestamp: Date.UTC(2026, 6, 23, 10, 20),
    memoryTransitionLabel: '学习阶段 → 复习阶段',
    memoryStateBeforeLabel: '学习阶段',
    memoryStateAfterLabel: '复习阶段',
    memoryStabilityBeforeDays: 1.5,
    memoryStabilityAfterDays: 2.5,
    memoryDifficultyBefore: 6.4,
    memoryDifficultyAfter: 5.9,
    nextReviewLabel: '明天 09:30',
    nextReviewAtTimestamp: Date.UTC(2026, 6, 24, 9, 30),
    nextReviewIntervalDays: 1,
    stageImpactLabel: '证据与边界：已达成 2 / 5 项条件',
    stageLabel: '证据与边界',
    stageProgressPercent: 40,
    stageSatisfiedRuleCount: 2,
    stageTotalRuleCount: 5,
    stageCriteria: [
      { label: '完成关键练习', satisfied: true },
      { label: '补足验证证据', satisfied: false },
      { label: '通过复习检查', satisfied: true },
      { label: '连续稳定作答', satisfied: false },
      { label: '完成阶段复盘', satisfied: false },
    ],
    isFresh: true,
  },
  nextAction: {
    state: 'ready',
    title: '继续今日复习',
    detail: '还有 2 张可立即练习，预计 9 分钟。',
    actionLabel: '继续下一张',
    remainingCount: 2,
  },
  scheduleSummary: {
    budgetMinutes: 25,
    plannedMinutes: 13,
    readyCount: 2,
    laterCount: 1,
    earlyExposureCount: 1,
    completedCount: 1,
    explanation:
      '先处理已经到期的卡，再练当前阶段重点；剩余时间用于提前接触下一阶段。',
  },
  futureLoad: {
    status: 'ready',
    title: '未来 7 天负载',
    explanation:
      '按当前记忆状态、每日 25 分钟预算和阶段引入节奏预测；完成复习后会随新状态调整。',
    nextReviewLabel: '预计明天 09:30',
    refreshExplanation:
      '打开应用、完成正式复习、恢复暂停计划或到达排期时间时，系统会自动刷新队列与未来负载。',
    forecastBasis: [
      {
        id: 'daily-budget',
        label: '每日预算',
        value: '25 分钟',
        explanation: '限制每天可安排的正式复习与预计新卡总量。',
      },
      {
        id: 'confirmed-due',
        label: '7 天确定到期',
        value: '18 卡次',
        explanation: '只统计已经存在 FSRS 到期时间的任务。',
      },
      {
        id: 'active-stage',
        label: '当前阶段待引入',
        value: '4 张',
        explanation: '按阶段优先级与剩余预算推演可能首次练习的卡片。',
      },
    ],
    lockedStage: {
      stageLabel: '后续锁定阶段 · 连续追问',
      cardCountLabel: '5 张卡',
      explanation: '不会为尚未解锁的 5 张卡编造日期；阶段解锁后再参与预测。',
    },
    days: [
      {
        id: 'day-1',
        label: '明天',
        scheduledCount: 3,
        newCount: 1,
        confirmedDueCount: 3,
        predictedIntroductionCount: 1,
        estimatedMinutes: 18,
        cardTitles: ['缓存一致性', '幂等重试'],
      },
      {
        id: 'day-2',
        label: '周五',
        scheduledCount: 2,
        newCount: 1,
        confirmedDueCount: 2,
        predictedIntroductionCount: 1,
        estimatedMinutes: 14,
        cardTitles: ['项目证据'],
      },
      {
        id: 'day-3',
        label: '周六',
        scheduledCount: 4,
        newCount: 0,
        confirmedDueCount: 4,
        predictedIntroductionCount: 0,
        estimatedMinutes: 20,
        cardTitles: ['失败恢复', '边界条件'],
      },
      {
        id: 'day-4',
        label: '周日',
        scheduledCount: 2,
        newCount: 2,
        confirmedDueCount: 2,
        predictedIntroductionCount: 2,
        estimatedMinutes: 22,
        cardTitles: ['连续追问'],
      },
      {
        id: 'day-5',
        label: '周一',
        scheduledCount: 3,
        newCount: 1,
        confirmedDueCount: 3,
        predictedIntroductionCount: 1,
        estimatedMinutes: 17,
        cardTitles: ['数据指标'],
      },
      {
        id: 'day-6',
        label: '周二',
        scheduledCount: 1,
        newCount: 1,
        confirmedDueCount: 1,
        predictedIntroductionCount: 1,
        estimatedMinutes: 10,
        cardTitles: ['架构取舍'],
      },
      {
        id: 'day-7',
        label: '周三',
        scheduledCount: 3,
        newCount: 0,
        confirmedDueCount: 3,
        predictedIntroductionCount: 0,
        estimatedMinutes: 15,
        cardTitles: ['综合演练'],
      },
    ],
  },
  fsrsExplanation: {
    title: 'FSRS 如何安排每张卡',
    summary:
      'FSRS 根据每张卡的记忆状态和你的真实复习反馈，估算最合适的下一次复习时间。',
    steps: [
      {
        id: 'memory-state',
        title: '读取卡片记忆状态',
        detail: '结合难度、稳定性、上次复习和当前到期时间。',
      },
      {
        id: 'self-rating',
        title: '自评决定正式排期',
        detail: '忘记、困难、掌握、简单会产生不同的记忆状态变化。',
      },
      {
        id: 'next-due',
        title: '计算下次到期时间',
        detail: '卡片进入未来队列，到期后自动出现在“现在复习”。',
      },
    ],
    boundaryNotes: [
      'AI 评分不参与到期时间计算，只用于成长曲线、诊断和阶段条件。',
      '额外强化会保留回答、音频、自评与 AI 复盘，但不会改变正式 FSRS 排期。',
      '打开应用或到达计划时间后自动刷新，不需要等待系统主动通知。',
    ],
  },
  metrics: [
    {
      id: 'card-coverage',
      label: '卡片覆盖',
      value: '67%',
      numericValue: 67,
      explanation: '计划内 3 张卡已有 2 张产生完成态练习。',
      provenance: 'aggregate',
    },
    {
      id: 'stage-target',
      label: '阶段目标达成',
      value: `${reviewPlanProgressFixture.progressPercent}%`,
      numericValue: reviewPlanProgressFixture.progressPercent,
      explanation: '按各阶段可计算成功条件的真实满足情况聚合。',
      provenance: 'aggregate',
    },
    {
      id: 'today-schedule-completion',
      label: '今日安排完成度',
      value: '86%',
      numericValue: 86,
      explanation: '今日正式安排及已练去重卡片的完成比例。',
      provenance: 'aggregate',
    },
    {
      id: 'ai-coverage',
      label: 'AI 评分覆盖',
      value: '83%',
      numericValue: 83,
      explanation: '有有效 AI 复盘的练习次数，除以已完成练习次数。',
      provenance: 'aggregate',
    },
  ],
  recentGrowth: {
    title: '近期成长 · AI 评分记录',
    coverageLabel: '近 6 次练习 · 5 次有 AI 评分',
    explanation:
      '折线只连接已有 AI 分数，不为缺失练习补分；用于观察表达质量变化，不代表记忆强度。',
    points: [
      { id: 'attempt-1', label: '7/12', score: 58 },
      { id: 'attempt-2', label: '7/14', score: 63 },
      { id: 'attempt-3', label: '7/16', score: 67 },
      { id: 'attempt-4', label: '7/18', score: 72 },
      { id: 'attempt-5', label: '7/21', score: 78 },
    ],
    provenance: 'aggregate',
  },
  memoryDistribution: {
    title: '记忆状态分布',
    explanation:
      '由 FSRS 根据复习历史划分新卡、学习中、巩固中和再学习；这是排期状态，不是主观掌握度。',
    items: [
      { id: 'new', label: '新卡', count: 3, color: '#a1a1aa' },
      { id: 'learning', label: '学习中', count: 5, color: '#fbbf24' },
      { id: 'review', label: '巩固中', count: 11, color: '#38bdf8' },
      { id: 'relearning', label: '再学习', count: 2, color: '#fb7185' },
    ],
    provenance: 'scheduler',
  },
  stages: reviewPlanProgressFixture.stages.map(progress => {
    const stage = getFixtureStage(progress.stageId);
    return {
      id: stage.id,
      order: stage.order,
      title: stage.title,
      objective: stage.objective,
      status: progress.status,
      progressLabel:
        progress.satisfiedRuleCount === 0
          ? '尚未开始'
          : `成功规则 ${progress.satisfiedRuleCount} / ${progress.totalRuleCount}`,
      progressPercent: progress.progressPercent,
      criteriaLabels: stage.successCriteria.map((_rule, index) =>
        index < progress.satisfiedRuleCount
          ? `条件 ${index + 1} 已达成`
          : `条件 ${index + 1} 尚未达成`
      ),
      cardTitles: [
        stage.order === 1
          ? '如何先给出清晰结论？'
          : stage.order === 2
            ? '如何补齐证据与失败边界？'
            : '如何应对连续追问？',
      ],
      focusLabels: stage.focusAreas,
      entryConditionLabel: STAGE_ENTRY_LABELS[stage.id],
      completionPolicyLabel: `以下 ${stage.successCriteria.length} 项需全部满足`,
      criteria:
        stage.id === 'stage-2'
          ? [
              {
                id: 'attempts',
                label: '有效练习',
                currentLabel: '当前 3 次',
                targetLabel: '目标 5 次',
                status: 'pending',
                explanation: '需要足够练习证据，避免偶然一次高分直接晋级。',
                kind: 'exposure',
              },
              {
                id: 'rating-streak',
                label: '连续掌握',
                currentLabel: '当前 1 次',
                targetLabel: '目标连续 2 次',
                status: 'pending',
                explanation: '确认能力可以连续复现，而不是一次性发挥。',
                kind: 'mastery',
              },
              {
                id: 'ai-score',
                label: 'AI 评分',
                currentLabel: '当前 78 分',
                targetLabel: '目标 ≥ 75 分',
                status: 'satisfied',
                explanation: '只用于验证表达质量，不参与 FSRS 到期计算。',
                kind: 'mastery',
              },
              {
                id: 'due-rate',
                label: '到期完成率',
                currentLabel: '当前 86%',
                targetLabel: '目标 ≥ 85%',
                status: 'satisfied',
                explanation: '保证训练节奏可持续，不靠临时突击。',
                kind: 'maintenance',
              },
              {
                id: 'coverage',
                label: '卡片覆盖',
                currentLabel: '当前 3 / 4 张',
                targetLabel: '目标 ≥ 90%',
                status: 'pending',
                explanation: '避免只练熟悉的题而跳过关键薄弱卡。',
                kind: 'exposure',
              },
            ]
          : undefined,
      cards: STAGE_CARDS[stage.id],
      detailStatus: 'ready',
    };
  }),
  diagnoses: mapReviewPlanDiagnosesToDisplay({
    diagnoses: reviewPlanEvaluationFixture.diagnoses,
    attempts: reviewPlanDiagnosisAttemptsFixture,
  }),
  queue: [
    {
      id: 'queue-1',
      cardId: 'card-cache-consistency',
      title: '如何保证缓存与数据库一致性？',
      reasonLabels: [],
      estimatedMinutes: 5,
      scheduleLabel: '下次复习时间已由 FSRS 排定',
      scheduleAt: STORY_COMPLETED_DUE_AT,
      availability: 'ready',
      status: 'completed_today',
      selfRatingLabel: '掌握',
      completedAtLabel: '今天 10:20',
      stageLabel: '第 2 阶段 · 证据与边界',
      memoryLabel: '巩固中',
      arrangementExplanation: `本次「掌握」后，FSRS 已安排在 ${STORY_COMPLETED_DUE_LABEL} 再次复习。`,
    },
    {
      id: 'queue-2',
      cardId: 'card-idempotency',
      title: '重试机制如何避免重复执行？',
      reasonLabels: ['稍后可复习', '后续阶段预习'],
      estimatedMinutes: 4,
      scheduleLabel: '建议复习时间将在今天稍后到达',
      scheduleAt: STORY_NOW + 90 * 60 * 1_000,
      availability: 'later',
      status: 'pending',
      stageLabel: '第 2 阶段 · 证据与边界',
      memoryLabel: '学习中',
      arrangementExplanation:
        '尚未到建议复习时间，当前只展示排期，不会提前开始。',
    },
    {
      id: 'queue-3',
      cardId: 'card-project-metric',
      title: '如何证明这项优化是你推动的？',
      reasonLabels: ['阶段重点'],
      estimatedMinutes: 4,
      scheduleLabel: '今天建议复习',
      availability: 'ready',
      status: 'pending',
      stageLabel: '第 3 阶段 · 连续追问',
      memoryLabel: '新卡',
      arrangementExplanation: '今日预算仍有余量，作为后续阶段提前接触。',
      mode: 'reinforcement',
    },
  ],
  queueState: 'ready',
  adjustment: {
    status: 'applied',
    summary: '根据近两次练习，已在不改变总负担的前提下提前失败恢复卡片。',
  },
};
