import { reviewPlanOverviewReadyFixture } from 'renderer/videoStories/review-plan/shared';
// 复习总览从 Ready 同一布局演化出的非正常态 fixture。
import type { ReviewPlanOverviewDisplayModel } from '../../../model/reviewPlanDisplayModels';

const readyPlan = reviewPlanOverviewReadyFixture.plan;

const READY_LATER_SCHEDULE_AT = Date.now() + 2 * 24 * 60 * 60 * 1_000;
const READY_STAGE_SCHEDULE_AT = Date.now() + 2 * 24 * 60 * 60 * 1_000;

const READY_TODAY_ACTIVITY_RECORDS = [
  {
    id: 'activity-1',
    cardId: 'card-cache-consistency',
    title: '如何保证缓存与数据库一致性？',
    resultTones: ['mastery', 'hard'] as const,
    practiceCount: 2,
  },
  {
    id: 'activity-2',
    cardId: 'card-idempotency',
    title: '重试机制如何避免重复执行？',
    resultTones: ['again', 'hard'] as const,
    practiceCount: 2,
  },
  {
    id: 'activity-3',
    cardId: 'card-project-metric',
    title: '如何证明这项优化是你推动的？',
    resultTones: ['easy'] as const,
    practiceCount: 1,
  },
  {
    id: 'activity-4',
    cardId: 'card-tracing',
    title: '如何设计跨服务链路追踪？',
    resultTones: ['mastery'] as const,
    practiceCount: 1,
  },
  {
    id: 'activity-5',
    cardId: 'card-retry-budget',
    title: '重试预算如何避免级联放大？',
    resultTones: ['hard'] as const,
    practiceCount: 1,
  },
  {
    id: 'activity-6',
    cardId: 'card-incident',
    title: '线上故障复盘如何落到行动？',
    resultTones: ['again'] as const,
    practiceCount: 1,
  },
  {
    id: 'activity-7',
    cardId: 'card-api-contract',
    title: '如何让 API 契约兼容演进？',
    resultTones: ['easy', 'mastery'] as const,
    practiceCount: 2,
  },
  {
    id: 'activity-8',
    cardId: 'card-queue-backpressure',
    title: '队列背压如何保护下游？',
    resultTones: ['hard'] as const,
    practiceCount: 1,
  },
  {
    id: 'activity-9',
    cardId: 'card-schema-migration',
    title: 'Schema 迁移如何保持可回滚？',
    resultTones: ['mastery'] as const,
    practiceCount: 1,
  },
  {
    id: 'activity-10',
    cardId: 'card-deploy-safety',
    title: '发布策略如何降低变更风险？',
    resultTones: ['easy'] as const,
    practiceCount: 1,
  },
  {
    id: 'activity-11',
    cardId: 'card-auth-boundary',
    title: '鉴权边界如何避免越权？',
    resultTones: ['again'] as const,
    practiceCount: 1,
  },
  {
    id: 'activity-12',
    cardId: 'card-index-design',
    title: '索引设计如何验证收益？',
    resultTones: ['hard', 'hard'] as const,
    practiceCount: 2,
  },
  {
    id: 'activity-13',
    cardId: 'card-metrics',
    title: '指标体系如何支撑故障定位？',
    resultTones: ['mastery'] as const,
    practiceCount: 1,
  },
  {
    id: 'activity-14',
    cardId: 'card-timeout',
    title: '超时与取消如何协同？',
    resultTones: ['easy'] as const,
    practiceCount: 1,
  },
  {
    id: 'activity-15',
    cardId: 'card-locking',
    title: '分布式锁如何避免误删？',
    resultTones: ['again'] as const,
    practiceCount: 1,
  },
  {
    id: 'activity-16',
    cardId: 'card-streaming',
    title: '流式处理如何保证至少一次？',
    resultTones: ['mastery', 'easy'] as const,
    practiceCount: 2,
  },
  {
    id: 'activity-17',
    cardId: 'card-cache-key',
    title: '缓存键设计如何避免碰撞？',
    resultTones: ['hard'] as const,
    practiceCount: 1,
  },
  {
    id: 'activity-18',
    cardId: 'card-migration',
    title: '数据迁移如何控制窗口？',
    resultTones: ['mastery'] as const,
    practiceCount: 1,
  },
  {
    id: 'activity-19',
    cardId: 'card-testing',
    title: '测试金字塔如何服务交付？',
    resultTones: ['easy', 'mastery'] as const,
    practiceCount: 2,
  },
  {
    id: 'activity-20',
    cardId: 'card-architecture',
    title: '架构取舍如何解释边界？',
    resultTones: ['again'] as const,
    practiceCount: 1,
  },
];

/** Ready Story 专用的三关路径，仅复用现有阶段展示字段。 */
export const reviewPlanTrainingPathReadyFixture: ReviewPlanOverviewDisplayModel =
  {
    ...reviewPlanOverviewReadyFixture,
    plan: {
      ...readyPlan,
      currentStageLabel: '重点强化',
    },
    completionDelta: reviewPlanOverviewReadyFixture.completionDelta
      ? {
          ...reviewPlanOverviewReadyFixture.completionDelta,
          stageImpactLabel: '重点强化',
          stageLabel: '重点强化',
        }
      : undefined,
    queue: [
      {
        ...reviewPlanOverviewReadyFixture.queue[0],
        id: 'ready-due-stage',
        cardId: 'card-cache-consistency',
        status: 'pending' as const,
        availability: 'ready' as const,
        mode: 'scheduled' as const,
        reasonCodes: ['due', 'stage_priority'],
        reasonLabels: ['正式到期', '阶段补强'],
        stageLabel: '第 2 关 · 重点强化',
        scheduleLabel: '今天正式到期',
        arrangementExplanation: 'FSRS 已到期，本阶段补强已合并进入现在复习。',
        recommendation: { kind: 'today', dayIndex: 1 },
        selfRatingLabel: undefined,
        completedAtLabel: undefined,
      },
      {
        ...reviewPlanOverviewReadyFixture.queue[1],
        id: 'ready-later-non-stage',
        cardId: 'card-idempotency',
        availability: 'later' as const,
        mode: 'scheduled' as const,
        reasonCodes: ['scheduled'],
        reasonLabels: ['后续排期'],
        stageLabel: '第 2 关 · 重点强化',
        scheduleAt: READY_LATER_SCHEDULE_AT,
        scheduleLabel: '后天建议复习',
        arrangementExplanation:
          'FSRS 尚未到期，当前只展示后续排期，不提前开始。',
      },
      {
        ...reviewPlanOverviewReadyFixture.queue[2],
        id: 'ready-stage-not-due',
        cardId: 'card-project-metric',
        availability: 'ready' as const,
        mode: 'reinforcement' as const,
        reasonCodes: ['stage_priority', 'scheduled'],
        reasonLabels: ['阶段补强', '后续排期'],
        stageLabel: '第 2 关 · 重点强化',
        scheduleAt: READY_STAGE_SCHEDULE_AT,
        scheduleLabel: '阶段补强现在可复习 · 正式排期保留',
        arrangementExplanation:
          '阶段补强现在复习；正式复习还有 2 天，保留 FSRS 排期不提前修改。',
        recommendation: { kind: 'today', dayIndex: 1 },
      },
      {
        ...reviewPlanOverviewReadyFixture.queue[0],
        id: 'ready-due-non-stage',
        cardId: 'card-observability',
        title: '如何验证监控指标真的有效？',
        estimatedMinutes: 4,
        status: 'pending' as const,
        availability: 'ready' as const,
        mode: 'scheduled' as const,
        reasonCodes: ['due'],
        reasonLabels: ['正式到期'],
        stageLabel: '第 2 关 · 重点强化',
        scheduleLabel: '今天正式到期',
        arrangementExplanation: 'FSRS 已到期，进入现在复习。',
        recommendation: { kind: 'today', dayIndex: 1 },
        selfRatingLabel: undefined,
        completedAtLabel: undefined,
      },
    ],
    scheduleSummary: {
      ...reviewPlanOverviewReadyFixture.scheduleSummary,
      readyCount: 3,
      laterCount: 1,
      completedCount: 0,
      explanation:
        '本轮将复习 3 张卡，预计 13 分钟；另有 1 张后续排期。来源包括正式到期和阶段补强。',
    },
    todayActivity: {
      cardCount: 20,
      practiceCount: 26,
      progressedCriteriaCount: 2,
      records: READY_TODAY_ACTIVITY_RECORDS,
    },
    futureLoad: reviewPlanOverviewReadyFixture.futureLoad
      ? {
          ...reviewPlanOverviewReadyFixture.futureLoad,
          lockedStage: reviewPlanOverviewReadyFixture.futureLoad.lockedStage
            ? {
                ...reviewPlanOverviewReadyFixture.futureLoad.lockedStage,
                stageLabel: '后续锁定阶段 · 模拟考试',
              }
            : undefined,
          days: reviewPlanOverviewReadyFixture.futureLoad.days.map(day =>
            day.id === 'day-4' ? { ...day, cardTitles: ['模拟考试'] } : day
          ),
        }
      : undefined,
    stages: [
      {
        ...reviewPlanOverviewReadyFixture.stages[0],
        title: '基线摸底',
        objective: '完成全部计划卡的首次作答，识别需要补强的薄弱卡。',
        status: 'completed',
        progressLabel: '100%',
        progressPercent: 100,
        criteriaLabels: [],
        cardTitles: [],
        focusLabels: undefined,
        evaluationScopeLabel: undefined,
        entryConditionLabel: '计划创建后进入',
        completionPolicyLabel: '首次作答全部完成',
        criteria: undefined,
        cards: undefined,
      },
      {
        ...reviewPlanOverviewReadyFixture.stages[1],
        title: '重点强化',
        objective:
          '清除最近两次中的重来卡、通过计划标记的高优先级卡，并达到计划标准。',
        status: 'active',
        progressLabel: '已达成 1 / 3 项通关条件',
        progressPercent: 33,
        criteriaLabels: [],
        cardTitles: [],
        focusLabels: undefined,
        evaluationScopeLabel: undefined,
        entryConditionLabel: '基线摸底完成后进入',
        completionPolicyLabel: '三项条件全部达成后解锁模拟考试',
        criteria: [
          {
            id: 'again-clear',
            label: '重来卡补强',
            currentLabel: '已补强 4 / 4 张 · 100% · 还剩 0 张',
            targetLabel: '目标全部补强',
            progressPercent: 100,
            status: 'satisfied',
            explanation: '重来卡补强已完成，继续保持即可进入模拟考试。',
            kind: 'exposure',
          },
          {
            id: 'priority-pass',
            label: '高优先级卡通过（计划标记）',
            currentLabel: '已通过 5 / 7 张 · 71% · 还剩 2 张',
            targetLabel: '目标全部通过',
            progressPercent: 71,
            status: 'pending',
            explanation:
              '高优先级由计划标记决定，不等同于自评“困难”；“困难”通常仍处于风险，标记卡全部通过后，重点强化才算完成。',
            kind: 'mastery',
          },
          {
            id: 'overall-pass-rate',
            label: '整体通过率',
            currentLabel: '已通过 16 / 21 张 · 当前 76% · 还差 1 张',
            targetLabel: '目标 80%',
            progressPercent: 76,
            status: 'pending',
            explanation: '本计划要求整体通过率达到 80%，当前还差 1 张卡通过。',
            kind: 'mastery',
          },
        ],
        cards: undefined,
      },
      {
        ...reviewPlanOverviewReadyFixture.stages[2],
        title: '模拟考试',
        objective: '乱序作答并统一结算，达标后完成通关。',
        status: 'pending',
        progressLabel: '0%',
        progressPercent: 0,
        criteriaLabels: [],
        cardTitles: [],
        focusLabels: undefined,
        evaluationScopeLabel: undefined,
        entryConditionLabel: '以上 3 项全部达成后解锁模拟考试',
        completionPolicyLabel: '考试通过后完成计划',
        criteria: undefined,
        cards: undefined,
      },
    ],
  };

const pathStage = (
  stage: ReviewPlanOverviewDisplayModel['stages'][number],
  overrides: Partial<ReviewPlanOverviewDisplayModel['stages'][number]>
): ReviewPlanOverviewDisplayModel['stages'][number] => ({
  ...stage,
  ...overrides,
});

const pathStageTitles = {
  baseline: '基线摸底',
  focus: '重点强化',
  exam: '模拟考试',
} as const;

const mapPathStageTitles = (stages: ReviewPlanOverviewDisplayModel['stages']) =>
  stages.map(stage =>
    pathStage(stage, {
      title:
        stage.order === 1
          ? pathStageTitles.baseline
          : stage.order === 2
            ? pathStageTitles.focus
            : pathStageTitles.exam,
    })
  );

/** 基线摸底进行中的真实展示快照，入口仍然是当前队列。 */
export const reviewPlanTrainingPathBaselineFixture: ReviewPlanOverviewDisplayModel =
  {
    ...reviewPlanTrainingPathReadyFixture,
    plan: {
      ...reviewPlanTrainingPathReadyFixture.plan,
      currentStageLabel: '基线摸底',
    },
    nextAction: {
      ...reviewPlanTrainingPathReadyFixture.nextAction,
      title: '开始基线摸底',
      detail: '还有 3 张计划卡需要首次作答，预计 13 分钟。',
      actionLabel: '开始复习',
      action: 'practice',
      remainingCount: 3,
    },
    queue: reviewPlanTrainingPathReadyFixture.queue.map(item => ({
      ...item,
      stageLabel: '第 1 关 · 基线摸底',
      reasonLabels: item.reasonLabels.filter(label => label !== '阶段补强'),
      reasonCodes: item.reasonCodes?.filter(code => code !== 'stage_priority'),
    })),
    scheduleSummary: {
      ...reviewPlanTrainingPathReadyFixture.scheduleSummary,
      readyCount: 3,
      explanation: '本轮将完成基线摸底的首次作答，共 3 张卡，预计 13 分钟。',
    },
    stages: mapPathStageTitles(reviewPlanTrainingPathReadyFixture.stages).map(
      stage =>
        pathStage(stage, {
          status: stage.order === 1 ? 'active' : ('pending' as const),
          progressLabel:
            stage.order === 1 ? '已完成 1 / 3 张首次作答' : '已锁定',
          progressPercent: stage.order === 1 ? 33 : 0,
          criteria: undefined,
          criteriaLabels: [],
          cardTitles: [],
        })
    ),
  };

/** 重点强化门槛混合完成的正常态，作为 Ready 主 Story 数据源。 */
export const reviewPlanTrainingPathFocusFixture =
  reviewPlanTrainingPathReadyFixture;

/** 重点强化门槛已达成、唯一动作切换为模拟考试的展示快照。 */
export const reviewPlanTrainingPathExamFixture: ReviewPlanOverviewDisplayModel =
  {
    ...reviewPlanTrainingPathReadyFixture,
    plan: {
      ...reviewPlanTrainingPathReadyFixture.plan,
      currentStageLabel: '模拟考试',
    },
    queue: [],
    queueState: 'ready',
    queueMessage: undefined,
    nextAction: {
      state: 'ready',
      title: '开始模拟考试',
      detail: '本次将乱序作答 21 张计划卡并统一结算。',
      actionLabel: '开始模拟考试',
      action: 'exam',
      remainingCount: 21,
    },
    scheduleSummary: {
      ...reviewPlanTrainingPathReadyFixture.scheduleSummary,
      readyCount: 0,
      laterCount: 0,
      plannedMinutes: 0,
      explanation: '重点强化三项条件已达成，本轮进入模拟考试统一结算。',
    },
    stages: mapPathStageTitles(reviewPlanTrainingPathReadyFixture.stages).map(
      stage =>
        pathStage(stage, {
          status: stage.order < 3 ? 'completed' : 'active',
          progressLabel: stage.order < 3 ? '全部条件已达成' : '等待考试结算',
          progressPercent: stage.order < 3 ? 100 : 0,
          criteria: undefined,
          criteriaLabels: [],
          cardTitles: [],
        })
    ),
  };

/** 模拟考试失败后只回退未通过卡片的重点强化快照。 */
export const reviewPlanTrainingPathExamFailedFixture: ReviewPlanOverviewDisplayModel =
  {
    ...reviewPlanTrainingPathReadyFixture,
    plan: {
      ...reviewPlanTrainingPathReadyFixture.plan,
      currentStageLabel: '重点强化',
    },
    nextAction: {
      ...reviewPlanTrainingPathReadyFixture.nextAction,
      title: '继续重点强化',
      detail: '考试有 2 张卡未通过，本轮只补强这 2 张卡。',
      actionLabel: '开始复习',
      action: 'practice',
      remainingCount: 2,
    },
    queue: reviewPlanTrainingPathReadyFixture.queue.slice(0, 2).map(item => ({
      ...item,
      reasonCodes: ['stage_priority'],
      reasonLabels: ['阶段补强'],
      stageLabel: '第 2 关 · 重点强化',
      arrangementExplanation: '考试未通过卡仅回到重点强化，不重复已通过卡。',
      mode: 'reinforcement' as const,
    })),
    scheduleSummary: {
      ...reviewPlanTrainingPathReadyFixture.scheduleSummary,
      readyCount: 2,
      laterCount: 0,
      plannedMinutes: 8,
      explanation: '本轮只补强考试未通过的 2 张卡，预计 8 分钟。',
    },
    stages: mapPathStageTitles(reviewPlanTrainingPathReadyFixture.stages).map(
      stage =>
        pathStage(stage, {
          status:
            stage.order === 1
              ? 'completed'
              : stage.order === 2
                ? 'active'
                : 'pending',
          progressLabel:
            stage.order === 1
              ? '全部条件已达成'
              : stage.order === 2
                ? '已达成 0 / 3 项通关条件'
                : '已锁定',
          progressPercent: stage.order === 1 ? 100 : 0,
          criteria:
            stage.order === 2
              ? [
                  {
                    id: 'again-clear',
                    label: '重来卡补强',
                    currentLabel: '已补强 3 / 5 张 · 60% · 还剩 2 张',
                    targetLabel: '全部补强',
                    progressPercent: 60,
                    status: 'pending',
                    explanation:
                      '最近两次练习中出现过“重来”的卡片需要先完成补强；考试未通过卡也会计入待补强，修复后才能再次考试。',
                    kind: 'mastery',
                  },
                  {
                    id: 'priority-pass',
                    label: '高优先级卡通过（计划标记）',
                    currentLabel: '已通过 0 / 1 张 · 0% · 还剩 1 张',
                    targetLabel: '全部通过',
                    progressPercent: 0,
                    status: 'pending',
                    explanation:
                      '高优先级由计划标记决定，不等同于自评“困难”；考试未通过的高优先级卡需要修复后再次考试。',
                    kind: 'mastery',
                  },
                  {
                    id: 'overall-pass-rate',
                    label: '整体通过率',
                    currentLabel: '已通过 3 / 5 张 · 当前 60% · 还差 1 张',
                    targetLabel: '达到 80%',
                    progressPercent: 75,
                    status: 'pending',
                    explanation:
                      '按最近一次考试保留的累计通过结果计算，修复未通过卡后会实时更新。',
                    kind: 'mastery',
                  },
                ]
              : undefined,
          lastExamResultNotice:
            stage.order === 2
              ? {
                  status: 'failed',
                  title: '上次模拟考试未通过',
                  detail:
                    '通过 3 / 5 张 · 60%；高优先级卡 0 / 1 张通过；还有 2 张失败卡待补强。',
                  failedCards: [
                    { cardId: 'exam-failed-1', title: '失败卡片一' },
                    { cardId: 'exam-failed-2', title: '失败卡片二' },
                  ],
                }
              : undefined,
        })
    ),
  };

type AvailableReviewPlanCompleteness = Extract<
  ReviewPlanOverviewDisplayModel['completeness'],
  { status: 'available' }
>;

/** 兜底 fixture 必须建立在已有真实可用完整度之上。 */
const requireAvailableCompleteness = (
  completeness: ReviewPlanOverviewDisplayModel['completeness']
): AvailableReviewPlanCompleteness => {
  if (completeness.status !== 'available') {
    throw new Error(
      'review_plan_story_fixture_requires_available_completeness'
    );
  }
  return completeness;
};

/** 关键结构完整、仅缺少部分解释的可用计划。 */
export const reviewPlanUsableIncompleteFixture: ReviewPlanOverviewDisplayModel =
  {
    ...reviewPlanOverviewReadyFixture,
    completeness: {
      status: 'available',
      percentage: 84,
      level: 'usable',
      missingLabels: ['训练依据', '卡片安排原因'],
    },
    stages: reviewPlanOverviewReadyFixture.stages.map(stage =>
      stage.status === 'active'
        ? {
            ...stage,
            detailStatus: 'partial',
            detailMessage:
              '阶段详情不完整：缺少 2 项条件进度；已有内容仍可用于复习，可重新生成补全。',
            criteria: stage.criteria?.slice(0, 3),
          }
        : stage
    ),
  };

/** AI 失败后已创建可执行的系统兜底计划，仍可继续复习。 */
export const reviewPlanSystemFallbackFixture: ReviewPlanOverviewDisplayModel = {
  ...reviewPlanOverviewReadyFixture,
  completeness: {
    ...requireAvailableCompleteness(
      reviewPlanOverviewReadyFixture.completeness
    ),
    generationNotice: {
      kind: 'system_fallback',
      message: 'AI 生成失败，已创建系统兜底计划；可重新生成计划。',
    },
  },
};

/** 关键结构缺失，保留产物但禁止开始复习。 */
export const reviewPlanBlockedIncompleteFixture: ReviewPlanOverviewDisplayModel =
  {
    ...reviewPlanOverviewReadyFixture,
    plan: {
      ...readyPlan,
      status: 'generation_failed',
      statusLabel: '等待补全',
      currentStageLabel: '阶段结构尚未通过校验',
    },
    completeness: {
      status: 'available',
      percentage: 58,
      level: 'blocked',
      missingLabels: ['训练阶段', '计划成功标准'],
    },
    stages: reviewPlanOverviewReadyFixture.stages.slice(0, 1),
    diagnoses: [],
    queue: [],
    queueState: 'empty',
    queueMessage: '计划关键结构补全前不会生成今日队列。',
    adjustment: { status: 'none' },
  };

/** 已创建计划壳，完整计划 AI 请求仍在生成。 */
export const reviewPlanGeneratingFixture: ReviewPlanOverviewDisplayModel = {
  ...reviewPlanOverviewReadyFixture,
  plan: {
    ...readyPlan,
    title: '系统设计补强',
    goal: '正在根据已选方向和卡片证据生成训练结构',
    status: 'generating',
    statusLabel: '生成中',
    currentStageLabel: '等待训练阶段',
  },
  completeness: {
    status: 'calculating',
    message: '完整计划正在生成，完成后将自动校验结构完整度。',
  },
  metrics: [],
  recentGrowth: {
    ...reviewPlanOverviewReadyFixture.recentGrowth,
    coverageLabel: '计划生成后开始记录',
    points: [],
  },
  memoryDistribution: {
    ...reviewPlanOverviewReadyFixture.memoryDistribution,
    items: [],
  },
  stages: [],
  futureLoad: {
    status: 'calculating',
    title: '未来 7 天负载',
    explanation: '训练阶段通过结构校验后，系统才会建立正式到期与预计引入负荷。',
    statusMessage: '正在建立未来负荷，请等待训练阶段与卡片归属完成校验。',
    nextReviewLabel: '等待计划结构',
    refreshExplanation:
      '计划生成完成后会自动计算，不会沿用其他计划的历史预测。',
    days: [],
  },
  diagnoses: [],
  queue: [],
  queueState: 'empty',
  queueMessage: '计划生成并通过关键校验后才会产生今日队列。',
  adjustment: { status: 'none' },
};

/** 完整计划请求失败且没有足够产物计算完整度。 */
export const reviewPlanGenerationFailedFixture: ReviewPlanOverviewDisplayModel =
  {
    ...reviewPlanGeneratingFixture,
    plan: {
      ...reviewPlanGeneratingFixture.plan,
      status: 'generation_failed',
      statusLabel: '生成失败',
    },
    completeness: {
      status: 'unavailable',
      message: '本次没有获得可校验的计划结构，已有方向和卡片选择仍然保留。',
    },
    futureLoad: {
      status: 'unavailable',
      title: '未来 7 天负载',
      explanation: '计划结构未通过校验，未来负荷无法可靠计算。',
      statusMessage:
        '未来负荷暂不可用：当前没有可验证的排期数据；不会补造到期日期或新卡引入日期。',
      nextReviewLabel: '等待重新生成',
      refreshExplanation:
        '重新生成计划并通过结构校验后，系统会建立新的负荷快照。',
      days: [],
    },
    queueMessage: '重新生成成功并通过关键校验后才会产生今日队列。',
  };

/** 强化阶段暂时没有立即可复习卡，只保留 FSRS 后续排期等待态。 */
export const reviewPlanNoTasksFixture: ReviewPlanOverviewDisplayModel = {
  ...reviewPlanOverviewReadyFixture,
  queue: [
    {
      ...reviewPlanOverviewReadyFixture.queue[1],
      id: 'no-tasks-future',
      cardId: 'card-idempotency',
      status: 'pending',
      availability: 'later',
      reasonLabels: ['后续排期'],
      scheduleAt: READY_LATER_SCHEDULE_AT,
      scheduleLabel: '后天建议复习',
      arrangementExplanation: 'FSRS 尚未到期，下一次正式复习时间保持不变。',
    },
  ],
  queueState: 'waiting',
  queueMessage:
    '当前阶段没有可立即复习的卡片；下一张 FSRS 排期将在后天可复习。',
  scheduleSummary: {
    ...reviewPlanOverviewReadyFixture.scheduleSummary,
    plannedMinutes: 0,
    readyCount: 0,
    laterCount: 1,
    earlyExposureCount: 0,
    completedCount: 0,
    explanation: '当前没有到期卡；下一张 FSRS 排期保留，可开始一轮巩固练习。',
  },
  todayActivity: {
    cardCount: 20,
    practiceCount: 26,
    progressedCriteriaCount: 0,
    records: READY_TODAY_ACTIVITY_RECORDS,
  },
  nextAction: {
    state: 'waiting',
    title: '当前阶段暂无立即任务',
    detail:
      '当前阶段没有可立即复习的卡片；可以开始一轮巩固练习，不会改变当前阶段或 FSRS 排期。下一张将在后天可练。',
    actionLabel: '开始巩固练习',
    action: 'consolidation',
    remainingCount: 0,
    availableAt: READY_LATER_SCHEDULE_AT,
  },
};

/** 今日队列包含需要优先补做的逾期卡片。 */
export const reviewPlanOverdueFixture: ReviewPlanOverviewDisplayModel = {
  ...reviewPlanOverviewReadyFixture,
  queueState: 'overdue',
  queueMessage: '有 2 张卡片已经逾期，建议优先完成后再继续新内容。',
  queue: reviewPlanOverviewReadyFixture.queue.map((item, index) =>
    index < 2
      ? {
          ...item,
          reasonLabels: ['已经逾期', ...item.reasonLabels],
          scheduleLabel: index === 0 ? '逾期 2 小时' : '逾期 1 天',
        }
      : item
  ),
};

/** AI 诊断缺失但本地聚合和 FSRS 报告仍完整可用。 */
export const reviewPlanPartialAiFixture: ReviewPlanOverviewDisplayModel = {
  ...reviewPlanOverviewReadyFixture,
  status: 'partial',
  statusMessage: 'AI 洞察部分缺失；聚合指标、FSRS 排期和已有诊断仍然有效。',
  diagnoses: reviewPlanOverviewReadyFixture.diagnoses.filter(
    diagnosis => diagnosis.provenance !== 'ai'
  ),
};

/** 计划暂停后保留历史报告但不参与排期。 */
export const reviewPlanPausedFixture: ReviewPlanOverviewDisplayModel = {
  ...reviewPlanOverviewReadyFixture,
  plan: {
    ...readyPlan,
    status: 'paused',
    statusLabel: '已暂停',
  },
  queue: [],
  queueState: 'paused',
  queueMessage: '暂停期间不会产生今日队列，历史报告和复习记录仍然保留。',
};

/** 归档计划保留完整报告，但退出日常计划与正式队列。 */
export const reviewPlanArchivedFixture: ReviewPlanOverviewDisplayModel = {
  ...reviewPlanPausedFixture,
  plan: {
    ...readyPlan,
    status: 'archived',
    statusLabel: '已归档',
  },
  nextAction: {
    state: 'archived',
    title: '计划已归档',
    detail: '恢复后会回到归档前状态，并根据最新记忆状态重新生成排期。',
    actionLabel: '恢复计划',
    remainingCount: 0,
  },
  queueMessage: '计划已归档；恢复后会回到归档前状态并重新计算排期。',
};

const COMPLETED_RULE_COUNTS: Record<string, number> = {
  'stage-1': 3,
  'stage-2': 5,
  'stage-3': 3,
};

/** 全部阶段完成后冻结报告并允许开始新计划。 */
export const reviewPlanCompletedFixture: ReviewPlanOverviewDisplayModel = {
  ...reviewPlanOverviewReadyFixture,
  plan: {
    ...readyPlan,
    status: 'completed',
    statusLabel: '已完成',
    currentStageLabel: '全部阶段已完成',
  },
  metrics: reviewPlanOverviewReadyFixture.metrics.map(metric =>
    metric.id === 'plan-progress'
      ? { ...metric, value: '100%', numericValue: 100 }
      : metric
  ),
  stages: reviewPlanOverviewReadyFixture.stages.map(stage => ({
    ...stage,
    status: 'completed',
    progressLabel: `成功规则 ${COMPLETED_RULE_COUNTS[stage.id]} / ${COMPLETED_RULE_COUNTS[stage.id]}`,
    progressPercent: 100,
  })),
  queue: [],
  queueState: 'completed',
  queueMessage: '当前计划目标已完成，报告和成长记录将继续保留。',
};

/** 考试通过后的完成态，保留 FSRS 排期并提供一轮巩固入口。 */
export const reviewPlanTrainingPathCompletedFixture: ReviewPlanOverviewDisplayModel =
  {
    ...reviewPlanCompletedFixture,
    plan: {
      ...reviewPlanCompletedFixture.plan,
      currentStageLabel: '训练路径已完成',
    },
    stages: mapPathStageTitles(reviewPlanCompletedFixture.stages).map(stage =>
      pathStage(stage, {
        status: 'completed',
        progressLabel: '全部条件已达成',
        progressPercent: 100,
      })
    ),
    queue: reviewPlanTrainingPathReadyFixture.queue
      .filter(item => item.availability === 'later')
      .map(item => ({
        ...item,
        id: 'completed-future-fsrs',
        reasonLabels: ['后续排期'],
        stageLabel: '训练路径已完成',
        arrangementExplanation: '模拟考试通过后，FSRS 后续排期保持不变。',
      })),
    queueState: 'waiting',
    queueMessage: '当前没有到期卡；FSRS 后续排期仍然保留。',
    scheduleSummary: {
      ...reviewPlanCompletedFixture.scheduleSummary,
      plannedMinutes: 0,
      readyCount: 0,
      laterCount: 1,
      earlyExposureCount: 0,
      completedCount: 0,
      explanation: '当前没有到期卡；FSRS 后续排期保留，可开始一轮巩固练习。',
    },
    todayActivity: {
      cardCount: 20,
      practiceCount: 26,
      progressedCriteriaCount: 3,
      records: READY_TODAY_ACTIVITY_RECORDS,
    },
    nextAction: {
      state: 'completed',
      title: '模拟考试已通过',
      detail: '训练路径已完成；可以开始一轮巩固练习，FSRS 排期保持不变。',
      actionLabel: '开始巩固练习',
      action: 'completed',
      remainingCount: 0,
    },
  };

/** 重大调整等待确认且当前计划版本继续可用。 */
export const reviewPlanAdjustmentFixture: ReviewPlanOverviewDisplayModel = {
  ...reviewPlanOverviewReadyFixture,
  adjustment: {
    status: 'approval_required',
    summary: '建议新增一个失败恢复补救阶段，确认前不会修改当前计划。',
  },
};
