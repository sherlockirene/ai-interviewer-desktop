import type { AudioBindingSegment } from 'renderer/application/domain/replay/audioBindings';
// E05 专属展示快照：只组合真实复习计划壳、总览、练习页和成长详情。
import type {
  CardReviewDimensionDetail,
  CardReviewMetadata,
} from 'renderer/application/domain/replay/review/types';
import {
  buildReviewScoreProfile,
  calculateCandidateInsightCompleteness,
  calculateReviewScoringCompleteness,
} from 'renderer/application/domain/replay/scoring';
import { buildCardGrowthDisplayModel } from 'renderer/features/reviewPlan/model/cardGrowthMapper';
import type { ReviewPlanStageCriterionDisplayModel } from 'renderer/features/reviewPlan/model/display/reviewPlanOverviewDisplayModel';
import type {
  CardGrowthDisplayModel,
  PracticeCardDisplayModel,
  ReviewPlanLibraryDisplayModel,
  ReviewPlanOverviewDisplayModel,
  ReviewPlanStageDisplayModel,
} from 'renderer/features/reviewPlan/model/reviewPlanDisplayModels';
import type {
  ReviewTrainingExamPracticePhase,
  ReviewTrainingExamPracticeState,
  ReviewTrainingExamState,
} from '../reviewTrainingExamStates';
import {
  REVIEW_TRAINING_EXAM_RATING_PLAN,
  type ReviewTrainingExamRatingValue,
} from './reviewTrainingExamRatingPlan';
import { transcriptAtProgress } from './reviewTrainingExamTranscriptPacing';

const E05_PLAN_ID = 'plan-e05-backend';
const E05_CARD_ID = 'card-e05-cache-consistency';
const E05_REINFORCEMENT_CARD_ID = 'card-e05-idempotency';
const E05_FSRS_SCHEDULE_AT_BY_CARD_ID: Readonly<Record<string, number>> = {
  'card-e05-cache-consistency': Date.parse('2026-07-31T09:30:00+08:00'),
  'card-e05-cache-order': Date.parse('2026-08-01T10:00:00+08:00'),
  'card-e05-compensation-task': Date.parse('2026-08-02T14:00:00+08:00'),
  'card-e05-version-guard': Date.parse('2026-08-03T09:30:00+08:00'),
  'card-e05-retry-observability': Date.parse('2026-08-04T15:30:00+08:00'),
  'card-e05-reconciliation-baseline': Date.parse('2026-08-05T10:00:00+08:00'),
  'card-e05-idempotency': Date.parse('2026-07-31T09:30:00+08:00'),
  'card-e05-compensation-retry': Date.parse('2026-08-01T14:00:00+08:00'),
  'card-e05-idempotency-state': Date.parse('2026-08-02T11:00:00+08:00'),
  'card-e05-alert-threshold': Date.parse('2026-08-03T16:00:00+08:00'),
  'card-e05-reconciliation': Date.parse('2026-08-05T10:00:00+08:00'),
  'card-e05-interview-summary': Date.parse('2026-08-06T09:30:00+08:00'),
};
const E05_NEXT_REVIEW_AT =
  E05_FSRS_SCHEDULE_AT_BY_CARD_ID[E05_CARD_ID] ??
  Date.parse('2026-07-31T09:30:00+08:00');

const E05_FSRS_COMPLETION_DELTA = {
  cardTitle: '缓存失效后的补偿路径',
  selfRatingLabel: '掌握',
  aiScoreLabel: '88',
  aiScore: 88,
  baselineScore: 62,
  scoreDelta: 26,
  practiceMode: 'exam' as const,
  completedAtLabel: '今天 10:20',
  completedAtTimestamp: Date.parse('2026-07-30T10:20:00+08:00'),
  memoryTransitionLabel: '学习中 → 巩固中',
  nextReviewLabel: '明天 09:30',
  nextReviewAtTimestamp: E05_NEXT_REVIEW_AT,
  stageImpactLabel: '模拟考试通过 · 训练路径已达标',
  stageProgressPercent: 100,
  isFresh: true,
};

const E05_COMPLETED_MEMORY_DISTRIBUTION: ReviewPlanOverviewDisplayModel['memoryDistribution'] =
  {
    title: '记忆状态分布',
    explanation:
      'FSRS 已将本次通过的卡片安排到巩固中，下一次按正式到期时间进入队列。',
    items: [
      { id: 'new', label: '新卡', count: 0, color: '#a1a1aa' },
      { id: 'learning', label: '学习中', count: 0, color: '#fbbf24' },
      { id: 'review', label: '巩固中', count: 12, color: '#38bdf8' },
      { id: 'relearning', label: '再学习', count: 0, color: '#fb7185' },
    ],
    provenance: 'scheduler' as const,
  };

const E05_FUTURE_LOAD: NonNullable<
  ReviewPlanOverviewDisplayModel['futureLoad']
> = {
  status: 'ready',
  title: '未来 7 天负载',
  explanation: 'FSRS 会根据每张卡的记忆状态安排下一次复习，不用每天整套重刷。',
  nextReviewLabel: '下一次复习 · 明天 09:30',
  refreshExplanation:
    '完成正式复习或到达排期时间后，系统会按最新记忆状态刷新。',
  days: [
    {
      id: 'e05-future-today',
      label: '今天',
      scheduledCount: 0,
      newCount: 0,
      estimatedMinutes: 0,
      cardTitles: [],
      confirmedDueCount: 0,
      predictedIntroductionCount: 0,
    },
    {
      id: 'e05-future-tomorrow',
      label: '明天',
      scheduledCount: 5,
      newCount: 0,
      estimatedMinutes: 12,
      cardTitles: ['缓存失效后的补偿路径', '重试机制如何避免重复执行？'],
      confirmedDueCount: 5,
      predictedIntroductionCount: 0,
    },
    {
      id: 'e05-future-day-3',
      label: '后天',
      scheduledCount: 3,
      newCount: 0,
      estimatedMinutes: 5,
      cardTitles: [
        '缓存失效后的补偿路径',
        '数据库与缓存更新顺序',
        '删除失败后的补偿任务',
        '并发读取时如何避免旧版本回写？',
        '重试积压该用什么指标发现？',
        '如何用对账确认没有遗漏？',
      ],
      confirmedDueCount: 3,
      predictedIntroductionCount: 0,
    },
    {
      id: 'e05-future-day-4',
      label: '周二',
      scheduledCount: 2,
      newCount: 0,
      estimatedMinutes: 3,
      cardTitles: ['一致性异常的对账与告警'],
      confirmedDueCount: 2,
      predictedIntroductionCount: 0,
    },
    {
      id: 'e05-future-day-5',
      label: '周三',
      scheduledCount: 0,
      newCount: 0,
      estimatedMinutes: 0,
      cardTitles: [],
      confirmedDueCount: 0,
      predictedIntroductionCount: 0,
    },
    {
      id: 'e05-future-day-6',
      label: '周四',
      scheduledCount: 2,
      newCount: 0,
      estimatedMinutes: 3,
      cardTitles: ['重试机制如何避免重复执行？'],
      confirmedDueCount: 2,
      predictedIntroductionCount: 0,
    },
    {
      id: 'e05-future-day-7',
      label: '周五',
      scheduledCount: 0,
      newCount: 0,
      estimatedMinutes: 0,
      cardTitles: [],
      confirmedDueCount: 0,
      predictedIntroductionCount: 0,
    },
  ],
  forecastBasis: [
    {
      id: 'e05-future-memory-state',
      label: '当前记忆状态',
      value: '巩固中',
      explanation: '通过的卡片进入正式巩固，不会每天从头开始。',
    },
    {
      id: 'e05-future-next-due',
      label: '最近到期',
      value: '明天 09:30',
      explanation: '下一次复习从最近到期的卡片开始。',
    },
    {
      id: 'e05-future-budget',
      label: '每日预算',
      value: '25 分钟',
      explanation: '负载会按每日预算分散到未来日期。',
    },
  ],
};

const createLibraryItem = (
  id: string,
  title: string,
  status: 'active' | 'paused' | 'completed' | 'archived',
  selected = false
) => ({
  id,
  title,
  status,
  statusLabel:
    status === 'active'
      ? '进行中'
      : status === 'paused'
        ? '已暂停'
        : status === 'completed'
          ? '已完成'
          : '已归档',
  updatedAtLabel: selected ? '今天更新' : '昨天',
  selected,
  goal: selected ? '把后端面试薄弱点练到可验证通过' : undefined,
  progressLabel: selected ? '训练路径 1 / 3 · 今日待复习' : undefined,
});

/** E05 左侧计划库只保留叙事所需的最小真实工作区数据。 */
export const reviewTrainingExamLibraryFixture: ReviewPlanLibraryDisplayModel = {
  searchQuery: '',
  sidebarCollapsed: false,
  bulkMode: false,
  selectedPlanId: E05_PLAN_ID,
  selection: {
    selectedPlanIds: [],
    matchingPlanIds: [E05_PLAN_ID],
    allMatchingSelected: false,
    groupOptions: [
      { groupId: 'active', label: '进行中', count: 1, planIds: [E05_PLAN_ID] },
      { groupId: 'paused', label: '已暂停', count: 0, planIds: [] },
      { groupId: 'completed', label: '已完成', count: 0, planIds: [] },
      { groupId: 'archived', label: '已归档', count: 0, planIds: [] },
    ],
    availableActions: [
      { id: 'pause', label: '暂停', tone: 'default', enabled: true },
      { id: 'archive', label: '归档', tone: 'default', enabled: true },
      { id: 'delete', label: '删除', tone: 'danger', enabled: true },
    ],
  },
  groups: [
    {
      id: 'active',
      label: '进行中',
      totalCount: 1,
      previewLimit: 5,
      page: 1,
      pageSize: 10,
      expanded: false,
      items: [createLibraryItem(E05_PLAN_ID, '后端面试冲刺', 'active', true)],
    },
  ],
};

const STAGE_COPY = [
  {
    title: '基线摸底',
    objective: '先完整走过计划题目，确认哪些题会、哪些题还不稳。',
  },
  {
    title: '重点强化',
    objective: '只练基线暴露出的薄弱卡，达到条件后解锁模拟考试。',
  },
  {
    title: '模拟考试',
    objective: '用整份题目乱序作答，验证准备是否真的稳定。',
  },
] as const;

const E05_REINFORCEMENT_CRITERIA: ReviewPlanStageCriterionDisplayModel[] = [
  {
    id: 'training-path:focus:again-clear',
    label: '重来卡补强',
    currentLabel: '已补强 0 / 4 张 · 0% · 还剩 4 张',
    targetLabel: '全部补强',
    progressPercent: 0,
    status: 'pending',
    explanation: '最近两次练习中出现过“重来”的卡片，需要先完成补强。',
    kind: 'mastery',
    sourceLabel: '系统策略',
  },
  {
    id: 'training-path:focus:high-priority',
    label: '高优先级卡通过',
    currentLabel: '已通过 0 / 3 张 · 0% · 还剩 3 张',
    targetLabel: '全部通过',
    progressPercent: 0,
    status: 'pending',
    explanation: '计划标记的高优先级卡，需要达到掌握标准。',
    kind: 'mastery',
    sourceLabel: '系统策略',
  },
  {
    id: 'training-path:focus:overall-rate',
    label: '整体通过率',
    currentLabel: '已通过 0 / 12 张 · 当前 0% · 还差 10 张',
    targetLabel: '达到 80%',
    progressPercent: 0,
    status: 'pending',
    explanation: '按已通过卡片占全部计划卡片的比例计算。',
    kind: 'mastery',
    sourceLabel: '系统策略',
  },
] as const;

const E05_BASELINE_QUEUE: ReviewPlanOverviewDisplayModel['queue'] = [
  {
    id: 'e05-queue-1',
    cardId: E05_CARD_ID,
    title: '缓存失效后的补偿路径',
    reasonLabels: ['面试复盘重点'],
    estimatedMinutes: 2,
    scheduleLabel: '今天建议复习',
    availability: 'ready',
    status: 'pending',
    stageLabel: '第 1 阶段 · 基线摸底',
    memoryLabel: '新卡',
    arrangementExplanation: '先用这张卡建立异常处理的当前基线。',
    mode: 'scheduled',
  },
  {
    id: 'e05-queue-2',
    cardId: 'card-e05-cache-order',
    title: '数据库与缓存更新顺序',
    reasonLabels: ['一致性基础'],
    estimatedMinutes: 2,
    scheduleLabel: '今天建议复习',
    availability: 'ready',
    status: 'pending',
    stageLabel: '第 1 阶段 · 基线摸底',
    memoryLabel: '新卡',
    arrangementExplanation: '补齐主路径中的写入顺序和旧值窗口。',
    mode: 'scheduled',
  },
  {
    id: 'e05-queue-3',
    cardId: 'card-e05-compensation-task',
    title: '删除失败后的补偿任务',
    reasonLabels: ['异常边界'],
    estimatedMinutes: 2,
    scheduleLabel: '今天建议复习',
    availability: 'ready',
    status: 'pending',
    stageLabel: '第 1 阶段 · 基线摸底',
    memoryLabel: '新卡',
    arrangementExplanation: '把失败窗口落成可追踪、可重试的任务。',
    mode: 'scheduled',
  },
  {
    id: 'e05-queue-4',
    cardId: 'card-e05-version-guard',
    title: '并发读取时如何避免旧版本回写？',
    reasonLabels: ['并发边界'],
    estimatedMinutes: 2,
    scheduleLabel: '今天建议复习',
    availability: 'ready',
    status: 'pending',
    stageLabel: '第 1 阶段 · 基线摸底',
    memoryLabel: '新卡',
    arrangementExplanation: '确认并发读取和版本校验的薄弱环节。',
    mode: 'scheduled',
  },
  {
    id: 'e05-queue-5',
    cardId: 'card-e05-retry-observability',
    title: '重试积压该用什么指标发现？',
    reasonLabels: ['可观测性'],
    estimatedMinutes: 2,
    scheduleLabel: '今天建议复习',
    availability: 'ready',
    status: 'pending',
    stageLabel: '第 1 阶段 · 基线摸底',
    memoryLabel: '新卡',
    arrangementExplanation: '把补偿任务的失败率、积压和修复耗时说清楚。',
    mode: 'scheduled',
  },
  {
    id: 'e05-queue-6',
    cardId: 'card-e05-reconciliation-baseline',
    title: '如何用对账确认没有遗漏？',
    reasonLabels: ['闭环验证'],
    estimatedMinutes: 2,
    scheduleLabel: '今天建议复习',
    availability: 'ready',
    status: 'pending',
    stageLabel: '第 1 阶段 · 基线摸底',
    memoryLabel: '新卡',
    arrangementExplanation: '用一张边界题检查是否能把方案落到验证。',
    mode: 'scheduled',
  },
  {
    id: 'e05-queue-7',
    cardId: E05_REINFORCEMENT_CARD_ID,
    title: '重试机制如何避免重复执行？',
    reasonLabels: ['高优先级'],
    estimatedMinutes: 2,
    scheduleLabel: '完成基线后强化',
    availability: 'later',
    status: 'pending',
    stageLabel: '第 2 阶段 · 重点强化',
    memoryLabel: '待强化',
    arrangementExplanation: '提前标出重试和幂等边界，便于后续强化。',
    mode: 'scheduled',
  },
  {
    id: 'e05-queue-8',
    cardId: 'card-e05-compensation-retry',
    title: '补偿任务失败后，怎样安全地再次执行？',
    reasonLabels: ['失败路径'],
    estimatedMinutes: 2,
    scheduleLabel: '完成基线后强化',
    availability: 'later',
    status: 'pending',
    stageLabel: '第 2 阶段 · 重点强化',
    memoryLabel: '待强化',
    arrangementExplanation: '针对基线暴露的失败补偿路径做定向强化。',
    mode: 'scheduled',
  },
  {
    id: 'e05-queue-9',
    cardId: 'card-e05-idempotency-state',
    title: '重复请求到来时，怎样复用已有结果？',
    reasonLabels: ['高优先级'],
    estimatedMinutes: 2,
    scheduleLabel: '完成基线后强化',
    availability: 'later',
    status: 'pending',
    stageLabel: '第 2 阶段 · 重点强化',
    memoryLabel: '待强化',
    arrangementExplanation: '把幂等键、状态机和结果复用练到稳定。',
    mode: 'scheduled',
  },
  {
    id: 'e05-queue-10',
    cardId: 'card-e05-alert-threshold',
    title: '补偿积压达到什么程度需要告警？',
    reasonLabels: ['可执行标准'],
    estimatedMinutes: 2,
    scheduleLabel: '完成基线后强化',
    availability: 'later',
    status: 'pending',
    stageLabel: '第 2 阶段 · 重点强化',
    memoryLabel: '待强化',
    arrangementExplanation: '把模糊的“做好监控”变成可判断的标准。',
    mode: 'scheduled',
  },
  {
    id: 'e05-queue-11',
    cardId: 'card-e05-reconciliation',
    title: '一致性异常的对账与告警',
    reasonLabels: ['可观测性'],
    estimatedMinutes: 2,
    scheduleLabel: '模拟考试时验证',
    availability: 'later',
    status: 'pending',
    stageLabel: '第 3 阶段 · 模拟考试',
    memoryLabel: '待验证',
    arrangementExplanation: '最后用指标验证补偿是否积压或遗漏。',
    mode: 'scheduled',
  },
  {
    id: 'e05-queue-12',
    cardId: 'card-e05-interview-summary',
    title: '如何把整套方案在面试中讲完整？',
    reasonLabels: ['模拟验证'],
    estimatedMinutes: 2,
    scheduleLabel: '模拟考试时验证',
    availability: 'later',
    status: 'pending',
    stageLabel: '第 3 阶段 · 模拟考试',
    memoryLabel: '待验证',
    arrangementExplanation: '最后把主路径、失败补偿和指标串成一段完整表达。',
    mode: 'scheduled',
  },
];

/** E05 自己拥有的总览基础数据；不从其他剧集 Story 目录借用 fixture。 */
const REVIEW_TRAINING_EXAM_OVERVIEW_BASE: ReviewPlanOverviewDisplayModel = {
  status: 'ready',
  plan: {
    id: E05_PLAN_ID,
    title: '后端面试冲刺',
    goal: '把一次发挥不理想的面试，拆成下一场前可执行的训练路径',
    statusLabel: '进行中',
    status: 'active',
    intensityLabel: '标准强度 · 每日约 30 分钟',
    currentStageLabel: '基线摸底',
    scheduleWindow: {
      rangeLabel: '8 月 14 日—9 月 10 日',
      durationDays: 28,
      remainingDays: 12,
      remainingLabel: '剩余 12 天',
      dailyBudgetLabel: '每日 30 分钟',
      cardCountLabel: '12 张卡片',
      cardCount: 12,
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
      id: E05_PLAN_ID,
      title: '后端面试冲刺',
      status: 'active',
      statusLabel: '进行中',
    },
  ],
  nextAction: {
    state: 'ready',
    title: '开始今日复习',
    detail: '计划周期还剩 12 天，先从基线摸底开始。',
    actionLabel: '开始今日复习',
    action: 'practice',
    remainingCount: 12,
  },
  scheduleSummary: {
    budgetMinutes: 30,
    plannedMinutes: 24,
    readyCount: 6,
    laterCount: 6,
    earlyExposureCount: 0,
    completedCount: 0,
    explanation: '先完成基线摸底，再按结果安排重点强化。',
  },
  metrics: [
    {
      id: 'stage-progress',
      label: '训练路径进度',
      value: '0%',
      numericValue: 0,
      explanation: '基线摸底尚未完成。',
      provenance: 'aggregate',
    },
    {
      id: 'today-queue',
      label: '今日待复习',
      value: '12 张',
      numericValue: 0,
      explanation: '今天先完成 6 张基线卡片，其余卡片按阶段排到后面。',
      provenance: 'scheduler',
    },
  ],
  recentGrowth: {
    title: '近期成长',
    coverageLabel: '面试复盘后建立基线',
    explanation: '后续练习结果会逐步形成成长记录。',
    points: [],
    provenance: 'aggregate',
  },
  memoryDistribution: {
    title: '记忆状态分布',
    explanation: '按每张卡的复习状态安排今天的顺序。',
    items: [
      { id: 'new', label: '新卡', count: 6, color: '#a1a1aa' },
      { id: 'learning', label: '学习中', count: 0, color: '#fbbf24' },
      { id: 'review', label: '巩固中', count: 0, color: '#38bdf8' },
      { id: 'relearning', label: '再学习', count: 0, color: '#fb7185' },
    ],
    provenance: 'scheduler',
  },
  stages: [
    {
      id: 'e05-training-stage-1',
      order: 1,
      title: STAGE_COPY[0].title,
      objective: STAGE_COPY[0].objective,
      status: 'active',
      progressLabel: '进行中',
      progressPercent: 42,
      criteriaLabels: ['完成计划卡片', '形成当前基线'],
      cardTitles: ['缓存失效后的补偿路径'],
      focusLabels: ['完整作答', '问题定位'],
      entryConditionLabel: '从面试后的复盘结果开始',
      completionPolicyLabel: '完成本阶段的基线卡片',
      detailStatus: 'ready',
      cards: [
        {
          cardId: E05_CARD_ID,
          title: '缓存失效后的补偿路径',
          priority: 'high',
          priorityLabel: '高优先级',
          reason: '面试复盘中需要重新梳理异常边界。',
          state: 'active',
        },
        {
          cardId: 'card-e05-cache-order',
          title: '数据库与缓存更新顺序',
          priority: 'medium',
          priorityLabel: '基础卡',
          reason: '确认主路径的写入顺序和旧值窗口。',
          state: 'active',
        },
        {
          cardId: 'card-e05-compensation-task',
          title: '删除失败后的补偿任务',
          priority: 'high',
          priorityLabel: '高优先级',
          reason: '确认失败后能否落成可追踪任务。',
          state: 'active',
        },
        {
          cardId: 'card-e05-version-guard',
          title: '并发读取时如何避免旧版本回写？',
          priority: 'medium',
          priorityLabel: '并发边界',
          reason: '确认版本校验和并发读取的处理方式。',
          state: 'active',
        },
        {
          cardId: 'card-e05-retry-observability',
          title: '重试积压该用什么指标发现？',
          priority: 'medium',
          priorityLabel: '可观测性',
          reason: '确认补偿失败能被及时发现。',
          state: 'active',
        },
        {
          cardId: 'card-e05-reconciliation-baseline',
          title: '如何用对账确认没有遗漏？',
          priority: 'medium',
          priorityLabel: '闭环验证',
          reason: '确认方案能通过数据对账完成验证。',
          state: 'active',
        },
      ],
    },
    {
      id: 'e05-training-stage-2',
      order: 2,
      title: STAGE_COPY[1].title,
      objective: STAGE_COPY[1].objective,
      status: 'pending',
      progressLabel: '已锁定',
      progressPercent: 0,
      criteriaLabels: ['基线摸底完成后解锁'],
      cardTitles: [
        '重试机制如何避免重复执行？',
        '补偿任务失败后，怎样安全地再次执行？',
        '重复请求到来时，怎样复用已有结果？',
        '补偿积压达到什么程度需要告警？',
      ],
      focusLabels: ['薄弱点', '反复练习'],
      entryConditionLabel: '基线摸底完成后进入',
      completionPolicyLabel: '按结果完成重点卡片',
      criteria: E05_REINFORCEMENT_CRITERIA,
      detailStatus: 'ready',
      cards: [
        {
          cardId: 'card-e05-idempotency',
          title: '重试机制如何避免重复执行？',
          priority: 'high',
          priorityLabel: '高优先级',
          reason: '用于强化失败路径和幂等边界。',
          state: 'locked',
        },
        {
          cardId: 'card-e05-compensation-retry',
          title: '补偿任务失败后，怎样安全地再次执行？',
          priority: 'high',
          priorityLabel: '失败路径',
          reason: '针对基线暴露的补偿路径进行强化。',
          state: 'locked',
        },
        {
          cardId: 'card-e05-idempotency-state',
          title: '重复请求到来时，怎样复用已有结果？',
          priority: 'high',
          priorityLabel: '高优先级',
          reason: '把幂等键、状态机和结果复用练到稳定。',
          state: 'locked',
        },
        {
          cardId: 'card-e05-alert-threshold',
          title: '补偿积压达到什么程度需要告警？',
          priority: 'medium',
          priorityLabel: '可执行标准',
          reason: '把模糊的监控要求变成可判断的标准。',
          state: 'locked',
        },
      ],
    },
    {
      id: 'e05-training-stage-3',
      order: 3,
      title: STAGE_COPY[2].title,
      objective: STAGE_COPY[2].objective,
      status: 'pending',
      progressLabel: '已锁定',
      progressPercent: 0,
      criteriaLabels: ['重点强化条件全部达成后解锁'],
      cardTitles: ['一致性异常的对账与告警', '如何把整套方案在面试中讲完整？'],
      focusLabels: ['乱序作答', '统一结算'],
      entryConditionLabel: '重点强化条件全部达成后解锁',
      completionPolicyLabel: '完成整份模拟考试',
      detailStatus: 'ready',
      cards: [
        {
          cardId: 'card-e05-reconciliation',
          title: '一致性异常的对账与告警',
          priority: 'medium',
          priorityLabel: '可观测性',
          reason: '用指标验证补偿没有积压或遗漏。',
          state: 'locked',
        },
        {
          cardId: 'card-e05-interview-summary',
          title: '如何把整套方案在面试中讲完整？',
          priority: 'high',
          priorityLabel: '模拟验证',
          reason: '把主路径、失败补偿和指标串成完整表达。',
          state: 'locked',
        },
      ],
    },
  ],
  diagnoses: [],
  queue: E05_BASELINE_QUEUE,
  queueState: 'ready',
  adjustment: { status: 'none' },
};

const stageStatus = (
  index: number,
  activeIndex: number
): ReviewPlanStageDisplayModel['status'] =>
  index < activeIndex
    ? 'completed'
    : index === activeIndex
      ? 'active'
      : 'pending';

const createTrainingPathStages = (
  activeIndex: number,
  examResult?: ReviewPlanStageDisplayModel['lastExamResultNotice']
): ReviewPlanStageDisplayModel[] =>
  REVIEW_TRAINING_EXAM_OVERVIEW_BASE.stages.map((stage, index) => ({
    ...stage,
    id: `e05-training-stage-${index + 1}`,
    order: index + 1,
    title: STAGE_COPY[index].title,
    objective: STAGE_COPY[index].objective,
    status: stageStatus(index, activeIndex),
    progressLabel:
      index < activeIndex
        ? '已完成'
        : index === activeIndex
          ? '进行中'
          : '已锁定',
    progressPercent: index < activeIndex ? 100 : index === activeIndex ? 42 : 0,
    entryConditionLabel:
      index === 0
        ? '从面试后的复盘结果开始'
        : index === 1
          ? '基线摸底完成后进入'
          : '重点强化条件全部达成后解锁',
    cards: stage.cards?.map(card => ({
      ...card,
      state:
        index < activeIndex
          ? 'completed'
          : index === activeIndex
            ? 'active'
            : 'locked',
    })),
    lastExamResultNotice: index === 1 ? examResult : undefined,
  }));

const createOverview = ({
  activeStage,
  nextAction,
  examResult,
  completed = false,
  showFsrsResult = false,
}: {
  activeStage: number;
  nextAction: ReviewPlanOverviewDisplayModel['nextAction'];
  examResult?: ReviewPlanStageDisplayModel['lastExamResultNotice'];
  completed?: boolean;
  showFsrsResult?: boolean;
}): ReviewPlanOverviewDisplayModel => {
  const overview: ReviewPlanOverviewDisplayModel = {
    ...REVIEW_TRAINING_EXAM_OVERVIEW_BASE,
    plan: {
      ...REVIEW_TRAINING_EXAM_OVERVIEW_BASE.plan,
      id: E05_PLAN_ID,
      title: '后端面试冲刺',
      goal: '把一次发挥不理想的面试，拆成下一场前可执行的训练路径',
      currentStageLabel: completed
        ? '训练路径已完成'
        : STAGE_COPY[activeStage].title,
    },
    stages: createTrainingPathStages(activeStage, examResult).map(stage =>
      completed
        ? {
            ...stage,
            status: 'completed',
            progressLabel: '已完成',
            progressPercent: 100,
            cards: stage.cards?.map(card => ({ ...card, state: 'completed' })),
          }
        : stage
    ),
    nextAction,
    completionDelta: showFsrsResult ? E05_FSRS_COMPLETION_DELTA : undefined,
  };

  if (!showFsrsResult) {
    return overview;
  }

  return {
    ...overview,
    futureLoad: E05_FUTURE_LOAD,
    memoryDistribution: E05_COMPLETED_MEMORY_DISTRIBUTION,
    metrics: [
      {
        id: 'stage-progress',
        label: '训练路径进度',
        value: '100%',
        numericValue: 100,
        explanation: '三阶段条件均已满足，进入正式巩固期。',
        provenance: 'aggregate',
      },
      {
        id: 'today-queue',
        label: '今日待复习',
        value: '0 张',
        numericValue: 100,
        explanation: '本轮考试已结算，后续按 FSRS 到期时间安排。',
        provenance: 'scheduler',
      },
    ],
    scheduleSummary: {
      ...overview.scheduleSummary,
      readyCount: 0,
      laterCount: overview.queue.length,
      plannedMinutes: 0,
      completedCount: 0,
      explanation: '本轮已完成；下一次正式复习由 FSRS 到期时间决定。',
    },
    queueState: 'waiting',
    queueMessage: '模拟考试通过；下一次复习会按 FSRS 排到明天 09:30。',
    queue: overview.queue.map(item => ({
      ...item,
      status: 'pending' as const,
      scheduleLabel: 'FSRS 已安排后续复习',
      scheduleAt:
        E05_FSRS_SCHEDULE_AT_BY_CARD_ID[item.cardId] ?? E05_NEXT_REVIEW_AT,
      availability: 'later' as const,
      memoryLabel: '巩固中',
      arrangementExplanation:
        '通过后的卡片按记忆状态分散到不同日期，按计划复习即可。',
    })),
  };
};

const E05_EXAM_FAILURE_NOTICE = {
  status: 'failed' as const,
  title: '第一次模拟考试未达标',
  detail: '通过 9 / 12 张 · 75%；还有 3 张失败卡需要整理和补强。',
  failedCards: [
    { cardId: 'card-e05-cache-consistency', title: '缓存失效后的补偿路径' },
    { cardId: 'card-e05-idempotency', title: '重试机制如何避免重复执行？' },
    { cardId: 'card-e05-reconciliation', title: '一致性异常的对账与告警' },
  ],
};

export const reviewTrainingExamInterviewRegretFixture = createOverview({
  activeStage: 0,
  nextAction: {
    state: 'ready',
    title: '开始今日复习',
    detail: '计划周期还剩 12 天，先从基线摸底开始。',
    actionLabel: '开始今日复习',
    action: 'practice',
    remainingCount: 12,
  },
});

export const reviewTrainingExamTrainingPathFixture =
  reviewTrainingExamInterviewRegretFixture;

export const reviewTrainingExamTodayReviewFixture = createOverview({
  activeStage: 0,
  nextAction: {
    state: 'ready',
    title: '开始基线摸底',
    detail: '今天先完整作答计划卡，建立你的当前基线。',
    actionLabel: '开始基线摸底',
    action: 'practice',
    remainingCount: 12,
  },
});

export const reviewTrainingExamExamReadyFixture = createOverview({
  activeStage: 2,
  nextAction: {
    state: 'ready',
    title: '开始模拟考试',
    detail: '重点强化已完成，接下来用乱序整卷统一验证。',
    actionLabel: '开始模拟考试',
    action: 'exam',
    remainingCount: 12,
  },
});

export const reviewTrainingExamFailedFixture = createOverview({
  activeStage: 1,
  nextAction: {
    state: 'ready',
    title: '整理新的薄弱点',
    detail: '考试未达标，先只处理这 3 张失败卡，再重新验证。',
    actionLabel: '进入薄弱点强化',
    action: 'practice',
    remainingCount: 2,
  },
  examResult: E05_EXAM_FAILURE_NOTICE,
});

export const reviewTrainingExamExamReadyRetryFixture = createOverview({
  activeStage: 1,
  nextAction: {
    state: 'ready',
    title: '再次开始模拟考试',
    detail: '新的薄弱点已经补强，重新用整份计划验证阶段条件。',
    actionLabel: '开始再次模拟考试',
    action: 'exam',
    remainingCount: 12,
  },
  examResult: E05_EXAM_FAILURE_NOTICE,
});

export const reviewTrainingExamPassedFixture = createOverview({
  activeStage: 2,
  nextAction: {
    state: 'completed',
    title: '模拟考试通过',
    detail: '通过率达到 88%，训练路径可以完成。',
    action: 'completed',
    remainingCount: 0,
  },
  showFsrsResult: true,
});

export const reviewTrainingExamCompleteFixture = createOverview({
  activeStage: 2,
  completed: true,
  nextAction: {
    state: 'completed',
    title: '训练路径完成',
    detail: '这份复习计划已经完成，可以把结果带到下一场面试。',
    action: 'completed',
    remainingCount: 0,
  },
  showFsrsResult: true,
});

const E05_REVIEW_INTENT = '考察缓存与数据库一致性方案的完整表达。';
const E05_REVIEW_CAPABILITIES = ['方案选择', '异常边界', '补偿机制'];
const E05_REVIEW_FOCUS = '补齐失败窗口与可靠补偿路径。';
const E05_REVIEW_DETAIL: Required<CardReviewDimensionDetail> = {
  strength: '回答围绕主路径展开，能够说明核心技术取舍。',
  gap: '失败路径的持久化补偿和可观测性仍需更具体。',
  improvementAction: '补充任务表、幂等键和补偿积压指标。',
  rewriteExample: '「删除失败先落任务表，再按业务主键幂等重试。」',
};

const createReviewDimension = (score: number, evidence: string) => ({
  score,
  evidence,
  detail: E05_REVIEW_DETAIL,
});

/** 构造真实复盘元数据，避免 ready 只剩一个空 status。 */
const buildE05ReadyReview = (
  score: number,
  inputHash: string
): CardReviewMetadata => {
  const dimensions = {
    relevance: createReviewDimension(
      score,
      '回答围绕缓存与数据库一致性目标展开。'
    ),
    reliability: createReviewDimension(
      score,
      '回答覆盖删除失败后的重试与补偿路径。'
    ),
    coverage: createReviewDimension(
      score,
      '回答覆盖正常路径、异常边界和并发风险。'
    ),
    substantiation: createReviewDimension(
      score,
      '回答给出任务表、对账和告警等可执行证据。'
    ),
    clarity: createReviewDimension(
      score,
      '回答按主路径、失败处理、兜底顺序展开.'
    ),
  };
  const scoreProfile = buildReviewScoreProfile(dimensions);
  if (!scoreProfile) {
    throw new Error('E05 story review dimensions must be complete');
  }
  const overall = {
    summary: '主路径方案完整，已覆盖失败补偿与可观测性。',
    fullRewriteExample:
      '先提交数据库再删除缓存；删除失败写入任务表，按幂等键重试并用对账兜底。',
  };
  return {
    version: 2,
    status: 'ready',
    generatedAt: Date.parse('2026-08-14T10:20:00+08:00'),
    inputCompleteness: 'with_candidate_answer',
    inputHash,
    intent: E05_REVIEW_INTENT,
    expectedCapabilities: E05_REVIEW_CAPABILITIES,
    dimensions,
    overall,
    reviewFocus: E05_REVIEW_FOCUS,
    priority: 'high',
    scoreProfile,
    scoringCompleteness: calculateReviewScoringCompleteness(dimensions),
    insightCompleteness: calculateCandidateInsightCompleteness({
      intent: E05_REVIEW_INTENT,
      expectedCapabilities: E05_REVIEW_CAPABILITIES,
      dimensions,
      overall,
      reviewFocus: E05_REVIEW_FOCUS,
      priority: 'high',
    }),
  };
};

export const REVIEW_TRAINING_EXAM_CANDIDATE_DIALOGUE = {
  baseline: {
    spokenText:
      '好的，我想想。先更新数据库，再删除缓存；如果删除失败，就写入任务表，按幂等键重试。',
    audioFile: 'audio/dialogue/e05-baseline-candidate.mp3',
    storageRef: 'practice-audio://e05-baseline-candidate',
    durationSec: 6.504,
  },
  baselineQ2: {
    spokenText:
      '好的，我想想。这个场景我会先保证写库成功，再删缓存，读取时用版本校验，避免旧值被重新写回来。',
    audioFile: 'audio/dialogue/e05-baseline-q2-candidate.mp3',
    storageRef: 'practice-audio://e05-baseline-q2-candidate',
    durationSec: 10.512,
  },
  baselineQ3: {
    spokenText:
      '我会把删除失败写成可靠任务，保存业务主键和重试次数，成功后更新状态，再用对账和告警看有没有积压。',
    audioFile: 'audio/dialogue/e05-baseline-q3-candidate.mp3',
    storageRef: 'practice-audio://e05-baseline-q3-candidate',
    durationSec: 10.944,
  },
  reinforcement: {
    spokenText:
      '好的，我想想。先生成业务幂等键，重试时先查状态，成功结果直接复用。',
    audioFile: 'audio/dialogue/e05-reinforcement-candidate.mp3',
    storageRef: 'practice-audio://e05-reinforcement-candidate',
    durationSec: 5.448,
  },
  exam: {
    spokenText:
      '我先说主路径：先写库，再删缓存；失败就落任务表，按幂等键重试，再用对账指标兜底。',
    audioFile: 'audio/dialogue/e05-exam-candidate.mp3',
    storageRef: 'practice-audio://e05-exam-candidate',
    durationSec: 6.24,
  },
  weakness: {
    spokenText:
      '好的，我想想。删除失败先落任务表，按幂等键重试，最后用对账找遗漏。',
    audioFile: 'audio/dialogue/e05-weakness-candidate.mp3',
    storageRef: 'practice-audio://e05-weakness-candidate',
    durationSec: 5.4,
  },
} as const;

const PRACTICE_SCENARIOS = {
  baseline: [
    {
      cardId: E05_CARD_ID,
      sourceLabel: '后端面试冲刺 · 基线摸底',
      questionText: '缓存失效后，如何保证数据一致性与失败补偿？',
      summary: '先更新数据库，再可靠删除缓存，并为失败补偿建立可重试路径。',
      keyPoints: [
        '先提交数据库，再删除缓存，减少旧值回填窗口。',
        '删除失败进入任务表或可靠消息，按幂等键持续重试。',
        '用对账和告警量化补偿积压与不一致窗口。',
      ],
      explanation: '先讲取舍，再覆盖主路径、异常边界和可观测性。',
      answerText: REVIEW_TRAINING_EXAM_CANDIDATE_DIALOGUE.baseline.spokenText,
      dialogueKey: 'baseline',
      contentVersion: 1,
      reviewScore: 70,
    },
    {
      cardId: 'card-e05-cache-order',
      sourceLabel: '后端面试冲刺 · 基线摸底',
      questionText: '数据库与缓存更新顺序不一致时，如何避免读到旧值？',
      summary: '固定写库与删缓存的顺序，再用版本或短暂保护减少旧值窗口。',
      keyPoints: [
        '先提交数据库，再删除缓存，避免缓存覆盖新值。',
        '并发读取时校验版本，必要时短暂保护热点键。',
        '用一致性指标观察旧值命中和缓存重建情况。',
      ],
      explanation: '从更新顺序切入，补充并发读取和可观测性边界。',
      answerText: REVIEW_TRAINING_EXAM_CANDIDATE_DIALOGUE.baselineQ2.spokenText,
      dialogueKey: 'baselineQ2',
      contentVersion: 2,
      reviewScore: 74,
    },
    {
      cardId: 'card-e05-compensation-task',
      sourceLabel: '后端面试冲刺 · 基线摸底',
      questionText: '删除缓存失败后，补偿任务如何做到可追踪且不丢失？',
      summary: '把删除失败持久化为可追踪任务，按幂等键重试并监控积压。',
      keyPoints: [
        '失败事件写入可靠任务表，保存业务主键和重试次数。',
        '消费者按幂等键重试，成功后记录完成状态。',
        '对账和告警发现长期未完成的补偿任务。',
      ],
      explanation: '把失败窗口落成可恢复任务，再说明重试和告警闭环。',
      answerText: REVIEW_TRAINING_EXAM_CANDIDATE_DIALOGUE.baselineQ3.spokenText,
      dialogueKey: 'baselineQ3',
      contentVersion: 3,
      reviewScore: 82,
    },
  ],
  reinforcement: [
    {
      cardId: E05_REINFORCEMENT_CARD_ID,
      sourceLabel: '后端面试冲刺 · 重点强化',
      questionText: '重试机制如何避免重复执行？',
      summary: '用业务幂等键、状态机和可重入处理避免失败重试造成重复副作用。',
      keyPoints: [
        '请求先生成业务幂等键，并在持久层建立唯一约束。',
        '处理状态区分处理中、成功和可重试失败，重复请求读取已有结果。',
        '副作用写入与状态变更保持可恢复，重试不重复扣费或发消息。',
      ],
      explanation: '先定义重复执行的边界，再说明幂等键、状态机和恢复策略。',
      answerText:
        REVIEW_TRAINING_EXAM_CANDIDATE_DIALOGUE.reinforcement.spokenText,
      dialogueKey: 'reinforcement',
      contentVersion: 2,
      reviewScore: 80,
    },
    {
      cardId: E05_CARD_ID,
      sourceLabel: '后端面试冲刺 · 重点强化',
      questionText: '缓存删除失败时，如何设计可重试的补偿路径？',
      summary: '让失败补偿具备持久化、幂等重试和最终对账能力。',
      keyPoints: [
        '删除失败先记录任务，不能只依赖内存重试。',
        '任务携带业务幂等键，重复消费只产生一次有效结果。',
        '补偿成功和长期失败分别进入对账与告警。',
      ],
      explanation: '把第一次考试暴露的缓存失败窗口拆成可执行的补偿步骤。',
      answerText:
        '我会先持久化删除任务，再按业务幂等键重试，最后用对账确认没有遗漏。',
      dialogueKey: 'reinforcement',
      contentVersion: 3,
      reviewScore: 76,
    },
  ],
  exam: [
    {
      cardId: E05_CARD_ID,
      sourceLabel: '后端面试冲刺 · 模拟考试',
      questionText: '缓存失效后，如何保证数据一致性与失败补偿？',
      summary: '模拟考试统一检查主路径、失败补偿和可观测性是否完整。',
      keyPoints: [
        '按写库、删缓存、可靠补偿的顺序回答主路径。',
        '说明幂等重试和对账如何缩小不一致窗口。',
        '用指标判断补偿是否积压并持续验证结果。',
      ],
      explanation:
        '考试结算只记录真实回答、自评和阶段结果，不在 UI 中计算 FSRS。',
      answerText: REVIEW_TRAINING_EXAM_CANDIDATE_DIALOGUE.exam.spokenText,
      dialogueKey: 'exam',
      contentVersion: 3,
      reviewScore: 60,
    },
    {
      cardId: E05_REINFORCEMENT_CARD_ID,
      sourceLabel: '后端面试冲刺 · 模拟考试',
      questionText: '重试机制如何避免重复执行并保持结果可追踪？',
      summary: '考试中同时验证幂等键、状态机和重复请求的结果复用。',
      keyPoints: [
        '先生成业务幂等键，并用唯一约束挡住重复提交。',
        '处理中、成功和失败状态要支持恢复和结果复用。',
        '副作用与状态变更都要能审计和重试。',
      ],
      explanation: '在统一考试中验证失败重试不会制造重复副作用。',
      answerText:
        '我会先生成幂等键，重试前查询状态；成功结果直接复用并保留审计记录。',
      dialogueKey: 'exam',
      contentVersion: 4,
      reviewScore: 78,
    },
    {
      cardId: 'card-e05-reconciliation',
      sourceLabel: '后端面试冲刺 · 模拟考试',
      questionText: '一致性异常如何通过对账与告警及时发现？',
      summary: '用对账任务发现遗漏，再用指标和告警推动补偿闭环。',
      keyPoints: [
        '按业务主键对比数据库、缓存和补偿任务的状态。',
        '记录积压量、失败率和修复耗时等可行动指标。',
        '超过阈值触发告警，并把修复结果回写审计记录。',
      ],
      explanation: '最后用可验证的指标确认补偿不是只停留在口头承诺。',
      answerText:
        '我会用业务主键做定期对账，监控补偿积压和失败率，超阈值就告警并追踪修复。',
      dialogueKey: 'exam',
      contentVersion: 5,
      reviewScore: 83,
    },
  ],
  weakness: [
    {
      cardId: E05_CARD_ID,
      sourceLabel: '后端面试冲刺 · 新薄弱点强化',
      questionText: '删除缓存失败时，补偿任务如何保证最终一致？',
      summary: '把删除失败持久化为可追踪任务，按幂等键重试并用对账发现遗漏。',
      keyPoints: [
        '失败事件先写入任务表，保留卡片和业务主键。',
        '消费者按幂等键重试，成功后记录完成状态。',
        '对账任务发现长期未完成项，并用告警推动处理。',
      ],
      explanation: '针对第一次考试暴露的失败补偿薄弱点进行定向练习。',
      answerText: REVIEW_TRAINING_EXAM_CANDIDATE_DIALOGUE.weakness.spokenText,
      dialogueKey: 'weakness',
      contentVersion: 4,
      reviewScore: 85,
    },
    {
      cardId: E05_REINFORCEMENT_CARD_ID,
      sourceLabel: '后端面试冲刺 · 新薄弱点强化',
      questionText: '补偿任务重试前，如何判断请求是否已经成功？',
      summary: '先查询幂等状态，再决定复用成功结果还是继续补偿。',
      keyPoints: [
        '每个任务保留稳定的业务幂等键和处理状态。',
        '重试前读取成功、处理中和失败状态，避免重复副作用。',
        '最终结果写回任务表，供对账和后续重试使用。',
      ],
      explanation: '把失败卡进一步拆成状态判断和安全重试两个动作。',
      answerText:
        '重试前先查幂等状态，成功就复用结果，未完成才继续处理并写回状态。',
      dialogueKey: 'weakness',
      contentVersion: 5,
      reviewScore: 79,
    },
  ],
} as const;

type PracticeScenario = keyof typeof PRACTICE_SCENARIOS;

interface PracticeFixtureConfig {
  scenario: PracticeScenario;
  practiceModeLabel: string;
  defaultPhase: ReviewTrainingExamPracticePhase;
  ratings: readonly ReviewTrainingExamRatingValue[];
  /** 总览队列中该阶段实际拥有的卡片数。视频只抽取其中的代表卡。 */
  queueTotal: number;
  /** 交互原型中允许点击推进的代表卡数量。 */
  sessionCardCount: number;
}

const PRACTICE_FIXTURE_CONFIG: Partial<
  Record<ReviewTrainingExamState, PracticeFixtureConfig>
> = {
  'baseline-practice': {
    scenario: 'baseline',
    practiceModeLabel: '基线摸底',
    defaultPhase: 'draft',
    ratings: REVIEW_TRAINING_EXAM_RATING_PLAN['baseline-practice'],
    queueTotal: 12,
    sessionCardCount: 3,
  },
  'reinforcement-practice': {
    scenario: 'reinforcement',
    practiceModeLabel: '重点强化',
    defaultPhase: 'answered',
    ratings: REVIEW_TRAINING_EXAM_RATING_PLAN['reinforcement-practice'],
    queueTotal: 4,
    sessionCardCount: 2,
  },
  'exam-in-progress': {
    scenario: 'exam',
    practiceModeLabel: '模拟考试 · 乱序作答',
    defaultPhase: 'draft',
    ratings: REVIEW_TRAINING_EXAM_RATING_PLAN['exam-in-progress'],
    queueTotal: 12,
    sessionCardCount: 3,
  },
  'weakness-practice': {
    scenario: 'weakness',
    practiceModeLabel: '新薄弱点强化',
    defaultPhase: 'answered',
    ratings: REVIEW_TRAINING_EXAM_RATING_PLAN['weakness-practice'],
    queueTotal: 3,
    sessionCardCount: 2,
  },
  'exam-in-progress-retry': {
    scenario: 'exam',
    practiceModeLabel: '再次模拟考试 · 乱序作答',
    defaultPhase: 'answered',
    ratings: REVIEW_TRAINING_EXAM_RATING_PLAN['exam-in-progress-retry'],
    queueTotal: 12,
    sessionCardCount: 3,
  },
};

export const reviewTrainingExamPracticeSessionCardCount = (
  stateId: ReviewTrainingExamPracticeState
): number => PRACTICE_FIXTURE_CONFIG[stateId]?.sessionCardCount ?? 0;

const candidateAudioBindingFor = (
  dialogueKey: keyof typeof REVIEW_TRAINING_EXAM_CANDIDATE_DIALOGUE
): AudioBindingSegment => {
  const dialogue = REVIEW_TRAINING_EXAM_CANDIDATE_DIALOGUE[dialogueKey];
  return {
    audioParty: 'local',
    boundAt: 1_786_000_000_000,
    captureConfig: { sampleRate: 48_000, source: 'e05-candidate-demo' },
    capturedAt: 1_785_999_999_000,
    compactEnabled: true,
    durationSec: dialogue.durationSec,
    effectiveSpeechSec: dialogue.durationSec,
    outputKind: 'compact',
    processingState: { status: 'ready', version: 1 },
    processingVersion: 1,
    segmentId: `e05-${dialogueKey}-candidate-answer`,
    semanticRole: 'candidate_answer_source',
    storageRef: dialogue.storageRef,
    vadEngine: 'silero',
  };
};

const isRevealedPhase = (phase: ReviewTrainingExamPracticePhase): boolean =>
  phase === 'revealed' || phase === 'rated';

const isAnsweredPhase = (phase: ReviewTrainingExamPracticePhase): boolean =>
  phase === 'answered' || isRevealedPhase(phase);

const createPracticeFixture = ({
  scenario,
  cardIndex,
  phase,
  progress,
  ratings,
  queueTotal,
}: PracticeFixtureConfig & {
  cardIndex: number;
  phase: ReviewTrainingExamPracticePhase;
  progress: number;
}): PracticeCardDisplayModel => {
  const cards = PRACTICE_SCENARIOS[scenario];
  const safeCardIndex = Math.min(
    Math.max(0, cardIndex),
    Math.max(0, cards.length - 1)
  );
  const card = cards[safeCardIndex];
  if (!card) {
    throw new Error(`E05 practice fixture has no card at index ${cardIndex}`);
  }
  const selectedRating = ratings[safeCardIndex];
  if (!selectedRating) {
    throw new Error(
      `E05 practice fixture has no rating at index ${safeCardIndex}`
    );
  }
  const revealed = isRevealedPhase(phase);
  const answered = isAnsweredPhase(phase);
  const rated = phase === 'rated';
  const currentAttemptId = `e05-${scenario}-${safeCardIndex}-current-attempt`;
  const hasAnswerText = answered;
  const currentAttempt = {
    id: currentAttemptId,
    label: '本次回答',
    status: 'idle' as const,
    isCurrent: true,
    answerText: hasAnswerText ? card.answerText : '',
    audioBindings: {
      questionSource: [],
      candidateAnswerSource: [candidateAudioBindingFor(card.dialogueKey)],
    },
    contentVersionLabel: `参考答案版本 ${card.contentVersion}`,
    detailRows: [
      '当前计划：后端面试冲刺',
      rated ? '本次用时：1 分 36 秒' : '回答草稿：尚未完成',
    ],
    selfRating: rated ? selectedRating : undefined,
    review: revealed
      ? buildE05ReadyReview(
          card.reviewScore,
          `e05-${scenario}-${safeCardIndex}-${phase}`
        )
      : undefined,
  };

  return {
    status: 'ready',
    card: {
      id: card.cardId,
      sourceLabel: card.sourceLabel,
      questionText: card.questionText,
      audioBindings: { questionSource: [], candidateAnswerSource: [] },
      summary: card.summary,
      keyPoints: [...card.keyPoints],
      explanation: card.explanation,
      contentVersion: card.contentVersion,
    },
    queueProgress: {
      current: safeCardIndex + 1,
      total: queueTotal,
      remainingMinutes: Math.max(2, queueTotal * 2 - (safeCardIndex + 1) * 2),
    },
    referenceVisibility: revealed ? 'revealed' : 'hidden',
    reviewPreference: {
      generateAiReview: hasAnswerText,
      canGenerateAiReview: hasAnswerText,
      unavailableReason: hasAnswerText
        ? undefined
        : '填写回答文字后可生成 AI 复盘',
    },
    attemptHistory: {
      selectedAttemptId: currentAttemptId,
      items: [currentAttempt],
    },
    speech: {
      mode: 'continuous_session',
      availability: 'available',
      captureStatus:
        phase === 'answering' || phase === 'draft'
          ? 'capturing'
          : phase === 'answered'
            ? 'stopped'
            : 'idle',
      recognitionStatus:
        phase === 'draft'
          ? 'recognizing'
          : phase === 'answered'
            ? 'completed'
            : 'idle',
      devices: [{ id: 'e05-mic', label: 'MacBook Pro 麦克风', selected: true }],
      partialTranscript:
        phase === 'draft'
          ? transcriptAtProgress(card.answerText, progress) || undefined
          : undefined,
    },
    rating: {
      selectedRating: rated ? selectedRating : null,
      canSubmit: revealed,
      answerEvidence: hasAnswerText ? 'text' : 'none',
    },
    attemptCount: revealed ? 1 : 0,
  };
};

const createGrowthFixture = (
  config: PracticeFixtureConfig,
  phase = config.defaultPhase,
  progress = phase === 'draft' ? 0.5 : 1,
  cardIndex = 0
): CardGrowthDisplayModel => {
  const practice = createPracticeFixture({
    ...config,
    cardIndex,
    phase,
    progress,
  });
  return buildCardGrowthDisplayModel({
    practice,
    baselineScore: 62,
    nextReviewLabel: isRevealedPhase(phase) ? '明天 09:30' : undefined,
  });
};

/** 按帧或交互阶段读取真实 Practice/CardGrowth 快照。 */
export const getReviewTrainingExamPracticeFixture = (
  stateId: ReviewTrainingExamState,
  phase?: ReviewTrainingExamPracticePhase,
  progress?: number,
  cardIndex = 0
): CardGrowthDisplayModel | undefined => {
  const config = PRACTICE_FIXTURE_CONFIG[stateId];
  return config
    ? createGrowthFixture(config, phase, progress, cardIndex)
    : undefined;
};

// 兼容既有 fixture 出口；正式状态映射使用上面的 phase-aware resolver。
export const reviewTrainingExamBaselinePracticeFixture =
  getReviewTrainingExamPracticeFixture('baseline-practice');
export const reviewTrainingExamFocusedReinforcementFixture =
  getReviewTrainingExamPracticeFixture('reinforcement-practice', 'rated');
export const reviewTrainingExamExamInProgressFixture =
  getReviewTrainingExamPracticeFixture('exam-in-progress');
export const reviewTrainingExamWeaknessReinforcementFixture =
  getReviewTrainingExamPracticeFixture('weakness-practice', 'revealed');
export const reviewTrainingExamReinforcementPracticeFixture =
  getReviewTrainingExamPracticeFixture('reinforcement-practice');
export const reviewTrainingExamWeaknessPracticeFixture =
  getReviewTrainingExamPracticeFixture('weakness-practice');
export const reviewTrainingExamExamInProgressRetryFixture =
  getReviewTrainingExamPracticeFixture('exam-in-progress-retry');

export const reviewTrainingExamFocusedReinforcementOverviewFixture =
  createOverview({
    activeStage: 1,
    nextAction: {
      state: 'ready',
      title: '开始重点强化',
      detail: '基线已完成，先处理高优先级和失败路径卡片。',
      actionLabel: '开始重点强化',
      action: 'practice',
      remainingCount: 4,
    },
  });

export const reviewTrainingExamWeaknessReinforcementOverviewFixture =
  createOverview({
    activeStage: 1,
    nextAction: {
      state: 'ready',
      title: '整理新的薄弱点',
      detail: '考试未达标，先只处理这 2 张失败卡，再重新验证。',
      actionLabel: '进入薄弱点强化',
      action: 'practice',
      remainingCount: 2,
    },
    examResult: E05_EXAM_FAILURE_NOTICE,
  });

export interface ReviewTrainingExamFixture {
  readonly kind: 'overview' | 'practice';
  readonly overview?: ReviewPlanOverviewDisplayModel;
  readonly growth?: CardGrowthDisplayModel;
  readonly practiceModeLabel?: string;
}

export const REVIEW_TRAINING_EXAM_FIXTURES: Record<
  ReviewTrainingExamState,
  ReviewTrainingExamFixture
> = {
  'interview-regret': {
    kind: 'overview',
    overview: reviewTrainingExamInterviewRegretFixture,
  },
  'training-path': {
    kind: 'overview',
    overview: reviewTrainingExamTrainingPathFixture,
  },
  'today-review': {
    kind: 'overview',
    overview: reviewTrainingExamTodayReviewFixture,
  },
  'baseline-practice': {
    kind: 'practice',
    growth: reviewTrainingExamBaselinePracticeFixture,
    practiceModeLabel: '基线摸底',
  },
  'focused-reinforcement': {
    kind: 'overview',
    overview: reviewTrainingExamFocusedReinforcementOverviewFixture,
  },
  'reinforcement-practice': {
    kind: 'practice',
    growth: reviewTrainingExamReinforcementPracticeFixture,
    practiceModeLabel: '重点强化',
  },
  'exam-ready': {
    kind: 'overview',
    overview: reviewTrainingExamExamReadyFixture,
  },
  'exam-in-progress': {
    kind: 'practice',
    growth: reviewTrainingExamExamInProgressFixture,
    practiceModeLabel: '模拟考试 · 乱序作答',
  },
  'exam-failed': {
    kind: 'overview',
    overview: reviewTrainingExamFailedFixture,
  },
  'weakness-reinforcement': {
    kind: 'overview',
    overview: reviewTrainingExamWeaknessReinforcementOverviewFixture,
  },
  'weakness-practice': {
    kind: 'practice',
    growth: reviewTrainingExamWeaknessPracticeFixture,
    practiceModeLabel: '新薄弱点强化',
  },
  'exam-ready-retry': {
    kind: 'overview',
    overview: reviewTrainingExamExamReadyRetryFixture,
  },
  'exam-in-progress-retry': {
    kind: 'practice',
    growth: reviewTrainingExamExamInProgressRetryFixture,
    practiceModeLabel: '再次模拟考试 · 乱序作答',
  },
  'exam-passed': {
    kind: 'overview',
    overview: reviewTrainingExamPassedFixture,
  },
  'training-complete': {
    kind: 'overview',
    overview: reviewTrainingExamCompleteFixture,
  },
};
