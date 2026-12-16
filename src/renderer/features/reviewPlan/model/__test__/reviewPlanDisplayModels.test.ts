// 复习计划 UI 展示模型的生产边界测试。

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  REVIEW_PLAN_LIBRARY_GROUP_ORDER,
  REVIEW_PLAN_LIBRARY_PAGE_SIZE,
  REVIEW_PLAN_LIBRARY_PREVIEW_LIMIT,
} from '../display/reviewPlanLibraryDisplayModel';
import type {
  CardGrowthDisplayModel,
  PlanAdjustmentDisplayModel,
  PracticeCardDisplayModel,
  ReviewDirectionSectionDisplayModel,
  ReviewPlanLibraryDisplayModel,
  ReviewPlanOverviewDisplayModel,
} from '../reviewPlanDisplayModels';

const planLibraryModel: ReviewPlanLibraryDisplayModel = {
  searchQuery: '',
  sidebarCollapsed: false,
  bulkMode: false,
  selectedPlanId: 'plan-1',
  selection: {
    selectedPlanIds: [],
    matchingPlanIds: ['plan-1'],
    allMatchingSelected: false,
    groupOptions: [
      {
        groupId: 'active',
        label: '进行中',
        count: 1,
        planIds: ['plan-1'],
      },
    ],
    availableActions: [],
  },
  groups: [
    {
      id: 'active',
      label: '进行中',
      totalCount: 6,
      previewLimit: 5,
      page: 1,
      pageSize: 10,
      expanded: false,
      items: [
        {
          id: 'plan-1',
          title: '后端表达强化',
          status: 'active',
          statusLabel: '进行中',
          updatedAtLabel: '刚刚更新',
          selected: true,
        },
      ],
    },
  ],
};

const publicModelPath = resolve(
  process.cwd(),
  'src/renderer/features/reviewPlan/model/reviewPlanDisplayModels.ts'
);

const directionModel: ReviewDirectionSectionDisplayModel = {
  status: 'ready',
  sourceLabel: '整轮复盘建议',
  directions: [
    {
      id: 'direction-1',
      title: '证据化表达',
      reason: '多题缺少可核对依据',
      expectedOutcome: '稳定说明依据和结果',
      focusDimensions: ['说服力'],
      priority: 'high',
      relatedCardCount: 2,
    },
  ],
  existingPlans: [
    {
      id: 'plan-1',
      title: '后端表达强化',
      statusLabel: '进行中',
    },
  ],
  provenance: {
    source: 'ai',
    label: 'AI 建议',
    explanation: '根据本轮已完成复盘的卡片生成。',
  },
};

const overviewModel: ReviewPlanOverviewDisplayModel = {
  status: 'ready',
  plan: {
    id: 'plan-1',
    title: '后端表达强化',
    goal: '稳定说明方案、边界和证据',
    statusLabel: '进行中',
    status: 'active',
    intensityLabel: '标准',
    currentStageLabel: '证据补齐',
  },
  completeness: {
    status: 'available',
    percentage: 100,
    level: 'complete',
    missingLabels: [],
  },
  nextAction: {
    state: 'ready',
    title: '继续今日复习',
    detail: '还有 1 张卡可立即练习。',
    actionLabel: '继续下一张',
    remainingCount: 1,
  },
  scheduleSummary: {
    budgetMinutes: 20,
    plannedMinutes: 4,
    readyCount: 1,
    laterCount: 0,
    earlyExposureCount: 0,
    completedCount: 0,
    explanation: '先完成当前到期卡片。',
  },
  availablePlans: [
    {
      id: 'plan-1',
      title: '后端表达强化',
      status: 'active',
      statusLabel: '进行中',
    },
  ],
  metrics: [
    {
      id: 'today-schedule-completion',
      label: '今日安排完成度',
      value: '86%',
      numericValue: 86,
      explanation: '今日正式安排及已练去重卡片的完成比例。',
      provenance: 'aggregate',
    },
  ],
  recentGrowth: {
    title: '近期成长',
    coverageLabel: '5 / 6 次有 AI 评分',
    explanation: '只连接已经存在的 AI 分数，不补齐缺失记录。',
    points: [{ id: 'attempt-1', label: '7/18', score: 68 }],
    provenance: 'aggregate',
  },
  memoryDistribution: {
    title: '记忆状态',
    explanation: '按 FSRS 当前状态统计，不等同于主观掌握度。',
    items: [{ id: 'review', label: '巩固中', count: 6, color: '#38bdf8' }],
    provenance: 'scheduler',
  },
  stages: [
    {
      id: 'stage-1',
      order: 1,
      title: '证据补齐',
      objective: '为核心结论补充依据',
      status: 'active',
      progressLabel: '3 / 6',
      progressPercent: 50,
      criteriaLabels: ['已完成 3 / 6 次有效练习'],
      cardTitles: ['如何保证缓存与数据库一致性？'],
    },
  ],
  diagnoses: [
    {
      id: 'diagnosis-1',
      title: '失败窗口仍不稳定',
      detail: '最近两次练习都遗漏补偿失败。',
      provenance: 'aggregate',
      tone: 'focus',
    },
  ],
  queue: [
    {
      id: 'queue-1',
      cardId: 'card-1',
      title: '如何保证缓存与数据库一致性？',
      reasonLabels: ['今日到期', '阶段重点'],
      estimatedMinutes: 4,
      scheduleLabel: '今天 18:00 前',
      availability: 'ready',
      status: 'pending',
      stageLabel: '第 1 阶段 · 证据补齐',
      memoryLabel: '学习中',
      arrangementExplanation: '已到建议复习时间。',
    },
  ],
  queueState: 'ready',
  adjustment: {
    status: 'applied',
    summary: '明日优先安排失败恢复卡片',
  },
};

const practiceModel: PracticeCardDisplayModel = {
  status: 'ready',
  card: {
    id: 'card-1',
    sourceLabel: '来自 7 月 18 日模拟面试',
    questionText: '如何保证缓存与数据库一致性？',
    audioBindings: { questionSource: [], candidateAnswerSource: [] },
    summary: '缓存一致性方案',
    keyPoints: ['更新顺序', '失败恢复'],
    explanation: '需要说明失败窗口、重试和幂等。',
    contentVersion: 2,
  },
  queueProgress: {
    current: 2,
    total: 6,
    remainingMinutes: 17,
  },
  referenceVisibility: 'hidden',
  reviewPreference: { generateAiReview: true },
  attemptHistory: {
    selectedAttemptId: 'attempt-current',
    items: [
      {
        id: 'attempt-current',
        label: '本次回答',
        status: 'idle',
        isCurrent: true,
        answerText: '',
        audioBindings: { questionSource: [], candidateAnswerSource: [] },
        contentVersionLabel: '参考答案版本 2',
        detailRows: ['当前计划：后端表达强化'],
      },
    ],
  },
  speech: {
    availability: 'available',
    mode: 'continuous_session',
    captureStatus: 'idle',
    recognitionStatus: 'idle',
    devices: [
      {
        id: 'device-1',
        label: 'MacBook Pro 麦克风',
        selected: true,
      },
    ],
  },
  rating: {
    selectedRating: null,
    canSubmit: false,
  },
  attemptCount: 3,
};

const growthModel: CardGrowthDisplayModel = {
  status: 'ready',
  practice: {
    ...practiceModel,
    attemptHistory: {
      selectedAttemptId: 'attempt-4',
      items: [
        {
          id: 'attempt-4',
          label: '第 4 次 · 7 月 22 日',
          status: 'done',
          isCurrent: false,
          answerText: '先更新数据库，再通过可靠事件删除缓存。',
          audioBindings: { questionSource: [], candidateAnswerSource: [] },
          contentVersionLabel: '参考答案版本 2',
          detailRows: ['自评：掌握', 'AI 总分：78'],
        },
      ],
    },
  },
  summary: {
    attemptCount: 4,
    aiCoverageLabel: '3 / 4 次',
    latestScoreLabel: '78',
    nextReviewLabel: '明天',
  },
  trend: [
    { attemptId: 'attempt-1', label: '首次', score: 42 },
    { attemptId: 'attempt-4', label: '最近', score: 78 },
  ],
};

const adjustmentModel: PlanAdjustmentDisplayModel = {
  planId: 'plan-1',
  planTitle: '后端工程师冲刺计划',
  status: 'approval_required',
  patchId: 'patch-1',
  title: '建议增加失败恢复阶段',
  summary: '连续两次遗漏失败窗口，需要集中训练。',
  changeLevel: 'major',
  changes: [
    {
      id: 'change-1',
      label: '计划阶段',
      before: '3 个阶段',
      after: '4 个阶段',
    },
  ],
  baseVersionLabel: 'v2',
  targetVersionLabel: '候选 v3',
  provenance: {
    evidenceLabel: '近 7 天练习聚合',
    proposalLabel: 'AI 计划调整建议',
    validationLabel: '客户端重大变更规则',
    decisionLabel: '等待用户确认',
  },
  createdAtLabel: '今天 20:40',
};

describe('review plan display model contracts', () => {
  it('provides one public display-model entry without UI dependencies', () => {
    expect(existsSync(publicModelPath)).toBe(true);
    const source = existsSync(publicModelPath)
      ? readFileSync(publicModelPath, 'utf8')
      : '';
    expect(source).toContain('复习计划展示模型');
    expect(source).not.toContain('react');
  });

  it('covers every confirmed UI module with source-aware fixtures', () => {
    expectTypeOf(directionModel).toMatchTypeOf<ReviewDirectionSectionDisplayModel>();
    expectTypeOf(overviewModel).toMatchTypeOf<ReviewPlanOverviewDisplayModel>();
    expectTypeOf(practiceModel).toMatchTypeOf<PracticeCardDisplayModel>();
    expectTypeOf(growthModel).toMatchTypeOf<CardGrowthDisplayModel>();
    expectTypeOf(adjustmentModel).toMatchTypeOf<PlanAdjustmentDisplayModel>();
    expectTypeOf(planLibraryModel).toMatchTypeOf<ReviewPlanLibraryDisplayModel>();
    expect(directionModel.provenance.source).toBe('ai');
    expect(overviewModel.metrics[0]?.provenance).toBe('aggregate');
  });

  it('keeps the confirmed library grouping and paging defaults stable', () => {
    expect(REVIEW_PLAN_LIBRARY_GROUP_ORDER).toEqual([
      'active',
      'paused',
      'completed',
      'archived',
    ]);
    expect(REVIEW_PLAN_LIBRARY_PREVIEW_LIMIT).toBe(5);
    expect(REVIEW_PLAN_LIBRARY_PAGE_SIZE).toBe(10);
  });
});
