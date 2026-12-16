// 持久化计划快照到已验收总览 UI 的纯映射测试。
import 'renderer/__test__/useChineseTestLanguage';
import { describe, expect, it } from 'vitest';
import type { ReviewPlanTrainingPath } from 'renderer/application/domain/reviewPlan/ReviewPlanTrainingPath';
import type {
  DailyQueueReasonCode,
  PracticeAttempt,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import {
  mapNextAction,
  mapReviewPlanBundleToOverview,
  mapReviewPlanGenerationJobToOverview,
} from '../reviewPlanOverviewMapper';

describe('mapReviewPlanBundleToOverview', () => {
  it('缺少分母时显示暂无而不伪造零进度', () => {
    const now = Date.parse('2026-08-18T09:00:00+08:00');
    const bundle: ReviewPlanVersionBundle = {
      plan: {
        id: 'plan-no-metric-denominator',
        status: 'active',
        currentVersionId: 'version-no-metric-denominator',
        graphSchemaVersion: 1,
        createdAt: now,
        updatedAt: now,
      },
      version: {
        id: 'version-no-metric-denominator',
        planId: 'plan-no-metric-denominator',
        versionNumber: 1,
        title: '暂无数据',
        goal: '验证无分母状态',
        rationale: '没有计划卡、阶段条件或完成记录',
        durationDays: 7,
        dailyMinutes: 20,
        intensity: 'standard',
        successCriteria: [],
        createdBy: 'system',
        createdAt: now,
      },
      stages: [],
      cards: [],
      newCardIntents: [],
    };

    const model = mapReviewPlanBundleToOverview({
      bundle,
      availableBundles: [bundle],
      completeness: {
        percentage: 100,
        level: 'complete',
        missingLabels: [],
        hasCriticalMissing: false,
      },
      now,
    });

    expect(model.metrics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'card-coverage', value: '暂无' }),
        expect.objectContaining({ id: 'stage-target', value: '暂无' }),
        expect.objectContaining({ id: 'today-schedule-completion', value: '暂无' }),
        expect.objectContaining({ id: 'ai-coverage', value: '暂无' }),
      ])
    );
    expect(model.metrics.every(metric => metric.numericValue === undefined)).toBe(
      true
    );
  });

  const buildQueueReasonInput = (
    stage: ReviewPlanTrainingPath['stage']
  ) => {
    const now = Date.parse('2026-08-18T09:00:00+08:00');
    const bundle: ReviewPlanVersionBundle = {
      plan: {
        id: 'plan-queue-reason-stage',
        status: 'active',
        currentVersionId: 'version-queue-reason-stage',
        graphSchemaVersion: 1,
        createdAt: now,
        updatedAt: now,
      },
      version: {
        id: 'version-queue-reason-stage',
        planId: 'plan-queue-reason-stage',
        versionNumber: 1,
        title: '队列来源标签',
        goal: '区分首次复习与阶段补强',
        rationale: '测试基线标签语义',
        durationDays: 3,
        dailyMinutes: 20,
        intensity: 'standard',
        successCriteria: [],
        createdBy: 'system',
        createdAt: now,
      },
      stages: [],
      cards: [],
      newCardIntents: [],
    };
    const trainingPath = {
      stage,
      action: stage === 'exam' ? 'exam' : 'practice',
      examCardIds: [],
      focusCardIds: [],
      baselineComplete: stage !== 'baseline',
      baselineCompletedCardCount: 0,
      cardCount: 1,
      focusGates: {},
    } as unknown as ReviewPlanTrainingPath;
    return {
      bundle,
      availableBundles: [bundle],
      completeness: {
        percentage: 100,
        level: 'complete' as const,
        missingLabels: [],
        hasCriticalMissing: false,
      },
      trainingPath,
      queue: {
        id: 'queue-queue-reason-stage',
        queueDate: '2026-08-18',
        generatedAt: now,
        ruleVersion: 'review-queue-v1',
        candidateCount: 1,
        deferredCount: 0,
        items: [
          {
            id: 'queue-queue-reason-stage-item',
            queueDate: '2026-08-18',
            cardId: 'card-queue-reason-stage',
            planIds: ['plan-queue-reason-stage'],
            stageIds: [],
            reasonCodes: ['new_card', 'stage_priority'] as DailyQueueReasonCode[],
            availability: 'ready' as const,
            availableAt: undefined as number | undefined,
            rank: 1,
            estimatedMinutes: 4,
            memoryVersion: 0,
            ruleVersion: 'review-queue-v1',
          },
        ],
      },
      now,
    };
  };

  it('基线摸底的新卡不显示阶段补强标签', () => {
    const model = mapReviewPlanBundleToOverview(
      buildQueueReasonInput('baseline')
    );

    expect(model.queue[0]?.reasonLabels).toEqual(['首次复习']);
  });

  it('重点强化卡仍显示阶段补强标签', () => {
    const model = mapReviewPlanBundleToOverview(
      buildQueueReasonInput('focus')
    );

    expect(model.queue[0]?.reasonLabels).toEqual(['首次复习', '阶段补强']);
  });

  it('考试失败回退卡显示明确的未通过来源和强化说明', () => {
    const input = buildQueueReasonInput('focus');
    input.queue.items[0] = {
      ...input.queue.items[0]!,
      reasonCodes: ['exam_failed', 'stage_priority', 'scheduled'],
      availability: 'ready',
      availableAt: Date.parse('2026-08-20T09:00:00+08:00'),
    };

    const model = mapReviewPlanBundleToOverview(input);

    expect(model.queue[0]?.reasonLabels).toEqual([
      '考试未通过',
      '阶段补强',
      '后续排期',
    ]);
    expect(model.queue[0]?.scheduleLabel).toBe('考试未通过 · 现在可复习');
    expect(model.queue[0]?.arrangementExplanation).toContain(
      '已回到重点强化'
    );
  });

  it('活动计划没有现在或后续排期时仍提供巩固入口', () => {
    const now = Date.parse('2026-08-18T09:00:00+08:00');
    const bundle: ReviewPlanVersionBundle = {
      plan: {
        id: 'plan-empty-queue',
        status: 'active',
        currentVersionId: 'version-empty-queue',
        graphSchemaVersion: 1,
        createdAt: now - 86_400_000,
        updatedAt: now,
      },
      version: {
        id: 'version-empty-queue',
        planId: 'plan-empty-queue',
        versionNumber: 1,
        title: '空队列兜底',
        goal: '仍可自由巩固',
        rationale: 'FSRS 当前没有未来排期',
        durationDays: 7,
        dailyMinutes: 20,
        intensity: 'standard',
        successCriteria: [],
        createdBy: 'system',
        createdAt: now - 86_400_000,
      },
      stages: [],
      cards: [],
      newCardIntents: [],
    };

    const model = mapReviewPlanBundleToOverview({
      bundle,
      availableBundles: [bundle],
      completeness: {
        percentage: 100,
        level: 'complete',
        missingLabels: [],
        hasCriticalMissing: false,
      },
      queue: {
        id: 'queue-empty-queue',
        queueDate: '2026-08-18',
        generatedAt: now,
        ruleVersion: 'review-queue-v1',
        candidateCount: 0,
        deferredCount: 0,
        items: [],
      },
      now,
    });

    expect(model.nextAction).toMatchObject({
      state: 'waiting',
      title: '当前没有到期卡',
      action: 'consolidation',
      actionLabel: '开始巩固练习',
    });
    expect(model.nextAction.title).not.toContain('今日复习已完成');
    expect(model.queueMessage).toContain('巩固练习');
  });

  it('重点强化阶段没有当前卡时仍提供不改变阶段的巩固入口', () => {
    const result = mapNextAction({
      planStatus: 'active',
      readyQueue: [],
      laterQueue: [
        {
          id: 'later-card',
        } as never,
      ],
      nextLaterAt: Date.parse('2026-08-20T09:00:00+08:00'),
      now: Date.parse('2026-08-18T09:00:00+08:00'),
      trainingAction: 'practice',
      examCardCount: 0,
    });

    expect(result).toMatchObject({
      state: 'waiting',
      title: '当前阶段暂无立即任务',
      action: 'consolidation',
      actionLabel: '开始巩固练习',
    });
    expect(result?.detail).toContain('不会改变当前阶段');
  });

  it('阶段目标达成指标跟随训练路径当前阶段，而不是旧通用阶段聚合', () => {
    const now = Date.parse('2026-08-18T09:00:00+08:00');
    const bundle: ReviewPlanVersionBundle = {
      plan: {
        id: 'plan-training-path-metric',
        status: 'active',
        currentVersionId: 'version-training-path-metric',
        graphSchemaVersion: 1,
        createdAt: now,
        updatedAt: now,
      },
      version: {
        id: 'version-training-path-metric',
        planId: 'plan-training-path-metric',
        versionNumber: 1,
        title: '训练路径指标',
        goal: '验证阶段指标来源',
        rationale: '训练路径是产品阶段的唯一判定来源',
        durationDays: 7,
        dailyMinutes: 20,
        intensity: 'standard',
        successCriteria: [],
        createdBy: 'system',
        createdAt: now,
      },
      stages: ['baseline', 'stabilize', 'transfer'].map((template, index) => ({
        id: `stage-training-path-metric-${index + 1}`,
        planVersionId: 'version-training-path-metric',
        order: index + 1,
        title: template,
        objective: template,
        focusAreas: [],
        successCriteria: [],
        kind: 'main' as const,
      })),
      cards: ['card-1', 'card-2', 'card-3'].map((cardId, index) => ({
        planVersionId: 'version-training-path-metric',
        stageId: 'stage-training-path-metric-1',
        cardId,
        priority: index === 0 ? 'high' : 'medium',
        reason: '指标来源测试',
        source: 'existing_card' as const,
      })),
      newCardIntents: [],
    };

    const model = mapReviewPlanBundleToOverview({
      bundle,
      availableBundles: [bundle],
      completeness: {
        percentage: 100,
        level: 'complete',
        missingLabels: [],
        hasCriticalMissing: false,
      },
      trainingPath: {
        stage: 'focus',
        action: 'practice',
        activeStageId: 'stage-training-path-metric-2',
        baselineComplete: true,
        baselineCompletedCardCount: 3,
        cardCount: 3,
        focusCardIds: ['card-1'],
        examCardIds: [],
        focusGates: {
          againClear: true,
          againCardCount: 0,
          againClearedCardCount: 0,
          againRemainingCount: 0,
          highPriorityPassed: false,
          highPriorityPassedCount: 0,
          highPriorityCardCount: 1,
          overallPassRate: 1 / 3,
          passedCardCount: 1,
          cardCount: 3,
          minimumOverallPassRate: 0.8,
          focusRoundComplete: false,
          allSatisfied: false,
        },
      } as unknown as ReviewPlanTrainingPath,
      now,
    });

    expect(model.metrics.find(metric => metric.id === 'stage-target')).toMatchObject({
      value: '33%',
      numericValue: 33,
    });
  });

  it('仅有可提前卡时，下一步动作不再误称为继续今日复习', () => {
    const result = mapNextAction({
      planStatus: 'active',
      readyQueue: [
        {
          id: 'ahead-card',
          recommendation: { kind: 'ahead', dayIndex: 2 },
          estimatedMinutes: 4,
        } as never,
      ],
      laterQueue: [],
      now: Date.parse('2026-08-18T09:00:00+08:00'),
      trainingAction: 'practice',
      examCardCount: 0,
    });

    expect(result).toMatchObject({
      state: 'ready',
      title: '提前开始后续复习',
      actionLabel: '开始后续复习',
      action: 'practice',
      remainingCount: 1,
    });
  });

  it('建议今日卡与可提前卡同时存在时，入口统计只对应本次启动的建议今日批次', () => {
    const result = mapNextAction({
      planStatus: 'active',
      readyQueue: [
        {
          id: 'today-card',
          recommendation: { kind: 'today', dayIndex: 1 },
          estimatedMinutes: 4,
        } as never,
        ...Array.from({ length: 4 }, (_, index) => ({
          id: `ahead-card-${index + 1}`,
          recommendation: { kind: 'ahead' as const, dayIndex: 2 },
          estimatedMinutes: 4,
        } as never)),
      ],
      laterQueue: [],
      now: Date.parse('2026-08-18T09:00:00+08:00'),
      trainingAction: 'practice',
      examCardCount: 0,
    });

    expect(result).toMatchObject({
      state: 'ready',
      title: '继续今日复习',
      action: 'practice',
      remainingCount: 1,
    });
    expect(result.detail).toContain('还有 1 张可立即练习');
    expect(result.detail).not.toContain('还有 5 张可立即练习');
  });

  it('总览对阶段任务与未来 FSRS 来源只展示一张当前卡并保留正式排期', () => {
    const dueAt = Date.parse('2026-08-20T09:00:00+08:00');
    const bundle: ReviewPlanVersionBundle = {
      plan: {
        id: 'plan-stage-future',
        status: 'active',
        currentVersionId: 'version-stage-future',
        graphSchemaVersion: 1,
        createdAt: 1,
        updatedAt: 2,
      },
      version: {
        id: 'version-stage-future',
        planId: 'plan-stage-future',
        versionNumber: 1,
        title: '阶段与排期计划',
        goal: '保留未来时间',
        rationale: '测试映射',
        durationDays: 7,
        dailyMinutes: 20,
        intensity: 'standard',
        successCriteria: [],
        createdBy: 'system',
        createdAt: 1,
      },
      stages: [
        {
          id: 'stage-future',
          planVersionId: 'version-stage-future',
          order: 1,
          title: '当前阶段',
          objective: '完成阶段任务',
          focusAreas: [],
          successCriteria: [],
          kind: 'main',
        },
      ],
      cards: [
        {
          planVersionId: 'version-stage-future',
          stageId: 'stage-future',
          cardId: 'card-stage-future',
          priority: 'high',
          reason: '阶段重点',
          source: 'existing_card',
        },
      ],
      newCardIntents: [],
    };
    const model = mapReviewPlanBundleToOverview({
      bundle,
      availableBundles: [bundle],
      completeness: {
        percentage: 100,
        level: 'complete',
        missingLabels: [],
        hasCriticalMissing: false,
      },
      queue: {
        id: 'queue-stage-future',
        queueDate: '2026-08-13',
        generatedAt: 2,
        ruleVersion: 'review-queue-v1',
        candidateCount: 1,
        deferredCount: 0,
        items: [
          {
            id: 'queue-stage-future-item',
            queueDate: '2026-08-13',
            cardId: 'card-stage-future',
            planIds: ['plan-stage-future'],
            stageIds: ['stage-future'],
            reasonCodes: ['stage_priority', 'scheduled'],
            availability: 'ready',
            availableAt: dueAt,
            rank: 1,
            estimatedMinutes: 4,
            memoryVersion: 1,
            ruleVersion: 'review-queue-v1',
            practiceMode: 'reinforcement',
            recommendation: { kind: 'today', dayIndex: 1 },
          },
        ],
      },
      now: Date.parse('2026-08-13T09:00:00+08:00'),
    });

    expect(model.queue).toHaveLength(1);
    expect(model.queue[0]).toMatchObject({
      cardId: 'card-stage-future',
      availability: 'ready',
      mode: 'reinforcement',
      scheduleAt: dueAt,
      reasonLabels: ['阶段补强', '后续排期'],
      recommendation: { kind: 'today', dayIndex: 1 },
      scheduleLabel: '阶段任务现在可复习 · 正式排期 8 月 20 日 09:00',
    });
    expect(model.queue[0]?.arrangementExplanation).toContain(
      '阶段任务现在可练'
    );
    expect(model.queue[0]?.arrangementExplanation).toContain(
      'FSRS 排期保留'
    );
  });

  it('考试完成不应从总览正式队列移除仍到期卡', () => {
    const now = Date.parse('2026-08-13T09:00:00+08:00');
    const bundle: ReviewPlanVersionBundle = {
      plan: {
        id: 'plan-exam-queue',
        status: 'active',
        currentVersionId: 'version-exam-queue',
        graphSchemaVersion: 1,
        createdAt: now - 86_400_000,
        updatedAt: now,
      },
      version: {
        id: 'version-exam-queue',
        planId: 'plan-exam-queue',
        versionNumber: 1,
        title: '考试队列一致性',
        goal: '保留正式到期入口',
        rationale: '考试不推进 FSRS',
        durationDays: 7,
        dailyMinutes: 20,
        intensity: 'standard',
        successCriteria: [],
        createdBy: 'system',
        createdAt: now - 86_400_000,
      },
      stages: [],
      cards: [
        {
          planVersionId: 'version-exam-queue',
          stageId: 'stage-exam-queue',
          cardId: 'card-exam-queue',
          priority: 'high',
          reason: '考试后仍需正式复习',
          source: 'existing_card',
        },
      ],
      newCardIntents: [],
    };
    const examAttempt: PracticeAttempt = {
      id: 'attempt-exam-queue',
      cardId: 'card-exam-queue',
      planId: 'plan-exam-queue',
      planVersionId: 'version-exam-queue',
      practiceMode: 'exam',
      answerText: '考试回答',
      audioBindings: [],
      cardSnapshot: {
        cardId: 'card-exam-queue',
        contentVersion: 1,
        questionText: '考试问题',
        capturedAt: now - 1_000,
      },
      status: 'completed',
      startedAt: now - 1_000,
      completedAt: now,
    };

    const model = mapReviewPlanBundleToOverview({
      bundle,
      availableBundles: [bundle],
      completeness: {
        percentage: 100,
        level: 'complete',
        missingLabels: [],
        hasCriticalMissing: false,
      },
      attempts: [examAttempt],
      queue: {
        id: 'queue-exam-queue',
        queueDate: '2026-08-13',
        generatedAt: now,
        ruleVersion: 'review-queue-v1',
        candidateCount: 1,
        deferredCount: 0,
        items: [
          {
            id: 'queue-exam-queue-item',
            queueDate: '2026-08-13',
            cardId: 'card-exam-queue',
            planIds: ['plan-exam-queue'],
            stageIds: ['stage-exam-queue'],
            reasonCodes: ['due'],
            availability: 'ready',
            availableAt: now,
            rank: 1,
            estimatedMinutes: 4,
            memoryVersion: 1,
            ruleVersion: 'review-queue-v1',
          },
        ],
      },
      now,
    });

    expect(model.queue).toEqual([
      expect.objectContaining({
        cardId: 'card-exam-queue',
        status: 'pending',
      }),
    ]);
  });

  it('训练路径进入模拟考试时保留考试动作而不伪造卡片队列', () => {
    const bundle: ReviewPlanVersionBundle = {
      plan: {
        id: 'plan-exam-action',
        status: 'active',
        currentVersionId: 'version-exam-action',
        graphSchemaVersion: 1,
        createdAt: 1,
        updatedAt: 1,
      },
      version: {
        id: 'version-exam-action',
        planId: 'plan-exam-action',
        versionNumber: 1,
        title: '考试动作计划',
        goal: '验证整套能力',
        rationale: '阶段条件已达成',
        durationDays: 7,
        dailyMinutes: 20,
        intensity: 'standard',
        successCriteria: [],
        createdBy: 'system',
        createdAt: 1,
      },
      stages: [],
      cards: [],
      newCardIntents: [],
    };
    const trainingPath = {
      action: 'exam',
      stage: 'exam',
      examCardIds: ['card-1', 'card-2'],
    } as unknown as ReviewPlanTrainingPath;

    const model = mapReviewPlanBundleToOverview({
      bundle,
      availableBundles: [bundle],
      completeness: {
        percentage: 100,
        level: 'complete',
        missingLabels: [],
        hasCriticalMissing: false,
      },
      trainingPath,
    });

    expect(model.nextAction).toMatchObject({
      action: 'exam',
      state: 'ready',
      title: '开始模拟考试',
      actionLabel: '开始模拟考试',
      remainingCount: 2,
    });
    expect(model.queue).toEqual([]);
  });

  it('训练路径已完成时，总览头部不应回退到旧阶段进度', () => {
    const bundle: ReviewPlanVersionBundle = {
      plan: {
        id: 'plan-completed-path',
        status: 'active',
        currentVersionId: 'version-completed-path',
        graphSchemaVersion: 1,
        createdAt: 1,
        updatedAt: 1,
      },
      version: {
        id: 'version-completed-path',
        planId: 'plan-completed-path',
        versionNumber: 1,
        title: '已完成训练路径',
        goal: '验证总览状态一致',
        rationale: '训练路径已通关但旧阶段聚合仍未完成',
        durationDays: 7,
        dailyMinutes: 20,
        intensity: 'standard',
        successCriteria: [],
        createdBy: 'system',
        createdAt: 1,
      },
      stages: [
        {
          id: 'baseline-stage',
          planVersionId: 'version-completed-path',
          order: 1,
          title: '基线摸底',
          objective: '完成首次作答',
          focusAreas: [],
          successCriteria: [{ type: 'minimum_attempts', count: 1 }],
          kind: 'main',
        },
      ],
      cards: [
        {
          planVersionId: 'version-completed-path',
          stageId: 'baseline-stage',
          cardId: 'card-1',
          priority: 'high',
          reason: '状态一致性测试',
          source: 'existing_card',
        },
      ],
      newCardIntents: [],
    };
    const trainingPath = {
      stage: 'completed',
      action: 'completed',
      baselineComplete: true,
      baselineCompletedCardCount: 1,
      cardCount: 1,
      focusCardIds: [],
      examCardIds: [],
      focusGates: {
        againClear: true,
        againRemainingCount: 0,
        highPriorityPassed: true,
        highPriorityPassedCount: 1,
        highPriorityCardCount: 1,
        overallPassRate: 1,
        passedCardCount: 1,
        cardCount: 1,
        minimumOverallPassRate: 0.8,
        focusRoundComplete: true,
        allSatisfied: true,
      },
    } as unknown as ReviewPlanTrainingPath;

    const model = mapReviewPlanBundleToOverview({
      bundle,
      availableBundles: [bundle],
      completeness: {
        percentage: 100,
        level: 'complete',
        missingLabels: [],
        hasCriticalMissing: false,
      },
      trainingPath,
    });

    expect(model.plan).toMatchObject({
      currentStageLabel: '全部阶段目标已达成',
      completionAvailable: true,
    });
    expect(model.nextAction).toMatchObject({
      action: 'completed',
      title: '模拟考试已通过',
      actionLabel: '开始巩固练习',
    });
  });

  it('训练路径已通关但仍有正式到期卡时优先提供正式复习入口', () => {
    const now = Date.parse('2026-08-13T09:00:00+08:00');
    const bundle: ReviewPlanVersionBundle = {
      plan: {
        id: 'plan-completed-ready',
        status: 'active',
        currentVersionId: 'version-completed-ready',
        graphSchemaVersion: 1,
        createdAt: now - 86_400_000,
        updatedAt: now,
      },
      version: {
        id: 'version-completed-ready',
        planId: 'plan-completed-ready',
        versionNumber: 1,
        title: '通关后正式复习',
        goal: '保留 FSRS 入口',
        rationale: '通关不应遮挡到期卡',
        durationDays: 7,
        dailyMinutes: 20,
        intensity: 'standard',
        successCriteria: [],
        createdBy: 'system',
        createdAt: now - 86_400_000,
      },
      stages: [],
      cards: [
        {
          planVersionId: 'version-completed-ready',
          stageId: 'stage-completed-ready',
          cardId: 'card-completed-ready',
          priority: 'medium',
          reason: '通关后到期',
          source: 'existing_card',
        },
      ],
      newCardIntents: [],
    };
    const trainingPath = {
      stage: 'completed',
      action: 'completed',
      baselineComplete: true,
      baselineCompletedCardCount: 1,
      cardCount: 1,
      focusCardIds: [],
      examCardIds: [],
      focusGates: {
        againClear: true,
        againRemainingCount: 0,
        highPriorityPassed: true,
        highPriorityPassedCount: 0,
        highPriorityCardCount: 0,
        overallPassRate: 1,
        passedCardCount: 1,
        cardCount: 1,
        minimumOverallPassRate: 0.8,
        focusRoundComplete: false,
        allSatisfied: true,
      },
    } as unknown as ReviewPlanTrainingPath;

    const model = mapReviewPlanBundleToOverview({
      bundle,
      availableBundles: [bundle],
      completeness: {
        percentage: 100,
        level: 'complete',
        missingLabels: [],
        hasCriticalMissing: false,
      },
      trainingPath,
      queue: {
        id: 'queue-completed-ready',
        queueDate: '2026-08-13',
        generatedAt: now,
        ruleVersion: 'review-queue-v1',
        candidateCount: 1,
        deferredCount: 0,
        items: [
          {
            id: 'queue-completed-ready-item',
            queueDate: '2026-08-13',
            cardId: 'card-completed-ready',
            planIds: ['plan-completed-ready'],
            stageIds: ['stage-completed-ready'],
            reasonCodes: ['due'],
            availability: 'ready',
            availableAt: now,
            rank: 1,
            estimatedMinutes: 4,
            memoryVersion: 1,
            ruleVersion: 'review-queue-v1',
          },
        ],
      },
      now,
    });

    expect(model.nextAction).toMatchObject({
      action: 'practice',
      state: 'ready',
      remainingCount: 1,
    });
    expect(model.queue).toEqual([
      expect.objectContaining({
        cardId: 'card-completed-ready',
        status: 'pending',
      }),
    ]);
  });

  it('活动系统兜底版本优先展示 bundle 并保留生成失败提示', () => {
    const bundle: ReviewPlanVersionBundle = {
      plan: {
        id: 'plan-fallback',
        status: 'active',
        currentVersionId: 'version-fallback',
        graphSchemaVersion: 1,
        createdAt: 1,
        updatedAt: 2,
      },
      version: {
        id: 'version-fallback',
        planId: 'plan-fallback',
        versionNumber: 1,
        title: '系统兜底计划',
        goal: '先按阶段规则开始复习',
        rationale: 'AI 生成失败',
        durationDays: 7,
        dailyMinutes: 20,
        intensity: 'standard',
        successCriteria: [],
        createdBy: 'system',
        createdAt: 1,
      },
      stages: [],
      cards: [],
      newCardIntents: [],
    };

    const model = mapReviewPlanBundleToOverview({
      bundle,
      availableBundles: [bundle],
      completeness: {
        percentage: 100,
        level: 'complete',
        missingLabels: [],
        hasCriticalMissing: false,
      },
      generationJob: {
        id: 'job-fallback',
        requestId: 'request-fallback',
        planId: bundle.plan.id,
        destination: { kind: 'new_plan' },
        cards: [],
        status: 'failed',
        attempt: 1,
        missingLabels: [],
        errorCode: 'review_plan_incomplete',
        createdAt: 1,
        updatedAt: 2,
      },
    });

    expect(model.status).toBe('ready');
    expect(model.plan.title).toBe('系统兜底计划');
    expect(model.completeness).toMatchObject({
      generationNotice: expect.objectContaining({
        kind: 'system_fallback',
        message: expect.stringContaining(
          'AI 生成失败，已创建系统兜底计划'
        ),
      }),
    });
  });

  it('当前 AI 版本不因历史 system fallback Job 被误标为兜底', () => {
    const bundle: ReviewPlanVersionBundle = {
      plan: {
        id: 'plan-ai-current',
        status: 'active',
        currentVersionId: 'version-ai-current',
        graphSchemaVersion: 1,
        createdAt: 1,
        updatedAt: 2,
      },
      version: {
        id: 'version-ai-current',
        planId: 'plan-ai-current',
        versionNumber: 2,
        title: '最新 AI 计划',
        goal: '继续执行当前版本',
        rationale: 'AI 已重新生成',
        durationDays: 7,
        dailyMinutes: 20,
        intensity: 'standard',
        successCriteria: [],
        createdBy: 'ai',
        createdAt: 2,
      },
      stages: [],
      cards: [],
      newCardIntents: [],
    };

    const model = mapReviewPlanBundleToOverview({
      bundle,
      availableBundles: [bundle],
      completeness: {
        percentage: 100,
        level: 'complete',
        missingLabels: [],
        hasCriticalMissing: false,
      },
      generationJob: {
        id: 'job-stale-fallback',
        requestId: 'request-stale-fallback',
        planId: bundle.plan.id,
        destination: { kind: 'new_plan' },
        cards: [],
        status: 'succeeded',
        attempt: 1,
        missingLabels: [],
        resultMode: 'system_fallback',
        warningCode: 'review_plan_ai_generation_fallback',
        createdAt: 1,
        updatedAt: 1,
      },
    });

    expect(model.completeness).not.toHaveProperty('generationNotice');
  });

  it('活动 AI 版本在排队重生成时保留 bundle 并展示非阻塞 notice', () => {
    const bundle: ReviewPlanVersionBundle = {
      plan: {
        id: 'plan-ai-queued',
        status: 'active',
        currentVersionId: 'version-ai-queued',
        graphSchemaVersion: 1,
        createdAt: 1,
        updatedAt: 2,
      },
      version: {
        id: 'version-ai-queued',
        planId: 'plan-ai-queued',
        versionNumber: 1,
        title: '可继续复习的计划',
        goal: '不阻塞今日练习',
        rationale: '保留当前版本',
        durationDays: 7,
        dailyMinutes: 20,
        intensity: 'standard',
        successCriteria: [],
        createdBy: 'ai',
        createdAt: 1,
      },
      stages: [],
      cards: [],
      newCardIntents: [],
    };

    const model = mapReviewPlanBundleToOverview({
      bundle,
      availableBundles: [bundle],
      completeness: {
        percentage: 100,
        level: 'complete',
        missingLabels: [],
        hasCriticalMissing: false,
      },
      generationJob: {
        id: 'job-ai-queued',
        requestId: 'request-ai-queued',
        planId: bundle.plan.id,
        destination: { kind: 'new_plan' },
        cards: [],
        status: 'queued',
        attempt: 1,
        missingLabels: [],
        createdAt: 1,
        updatedAt: 2,
      },
    });

    expect(model.status).toBe('ready');
    expect(model.plan.title).toBe('可继续复习的计划');
    expect(model.completeness).toMatchObject({
      generationNotice: {
        kind: 'generation_in_progress',
        message: expect.stringContaining('正在重新生成计划'),
      },
    });
  });

  it('总览头部展示计划周期、剩余天数、每日投入和卡片范围', () => {
    const createdAt = Date.parse('2026-07-23T00:00:00+08:00');
    const bundle: ReviewPlanVersionBundle = {
      plan: {
        id: 'plan-window',
        status: 'active',
        currentVersionId: 'version-window',
        graphSchemaVersion: 1,
        createdAt,
        updatedAt: createdAt,
      },
      version: {
        id: 'version-window',
        planId: 'plan-window',
        versionNumber: 1,
        title: '周期测试',
        goal: '按预算完成',
        rationale: '测试确定性排期',
        durationDays: 7,
        dailyMinutes: 20,
        intensity: 'standard',
        successCriteria: [],
        createdBy: 'user',
        createdAt,
      },
      stages: [
        {
          id: 'stage-window',
          planVersionId: 'version-window',
          order: 1,
          title: '当前阶段',
          objective: '完成卡片',
          focusAreas: [],
          successCriteria: [{ type: 'minimum_attempts', count: 1 }],
          kind: 'main',
        },
      ],
      cards: [
        {
          planVersionId: 'version-window',
          stageId: 'stage-window',
          cardId: 'card-window',
          priority: 'high',
          reason: '测试',
          source: 'existing_card',
        },
      ],
      newCardIntents: [],
    };

    const model = mapReviewPlanBundleToOverview({
      bundle,
      availableBundles: [bundle],
      completeness: {
        percentage: 100,
        level: 'complete',
        missingLabels: [],
        hasCriticalMissing: false,
      },
      now: Date.parse('2026-07-24T12:00:00+08:00'),
    });

    expect(model.plan.scheduleWindow).toEqual({
      rangeLabel: '7月23日—7月29日（7天）',
      remainingLabel: '剩余 6 天',
      dailyBudgetLabel: '20 分钟/天',
      cardCountLabel: '1 张卡',
      cardCount: 1,
      durationDays: 7,
      remainingDays: 6,
    });
  });

  it('把多张连续困难卡聚合为一条诊断并保留逐卡自评轨迹', () => {
    const now = Date.parse('2026-07-29T10:00:00+08:00');
    const bundle: ReviewPlanVersionBundle = {
      plan: { id: 'plan-1', status: 'active', currentVersionId: 'version-1', graphSchemaVersion: 1, createdAt: 1, updatedAt: now },
      version: { id: 'version-1', planId: 'plan-1', versionNumber: 1, title: '系统设计补强', goal: '稳定说明关键取舍', rationale: '连续困难', durationDays: 7, dailyMinutes: 20, intensity: 'standard', successCriteria: [{ type: 'card_coverage', rate: 1 }], createdBy: 'ai', createdAt: 1 },
      stages: [{ id: 'stage-1', planVersionId: 'version-1', order: 1, title: '关键取舍', objective: '补齐关键证据', focusAreas: ['完整度'], successCriteria: [{ type: 'minimum_attempts', count: 2 }], kind: 'main' }],
      cards: [
        { planVersionId: 'version-1', stageId: 'stage-1', cardId: 'card-cache', priority: 'high', reason: '连续困难', source: 'existing_card' },
        { planVersionId: 'version-1', stageId: 'stage-1', cardId: 'card-idempotency', priority: 'high', reason: '连续困难', source: 'existing_card' },
      ],
      newCardIntents: [],
    };
    const attempts = [
      ['attempt-cache-1', 'card-cache', '缓存一致性如何处理失败窗口？', 'hard', now - 4_000],
      ['attempt-cache-2', 'card-cache', '缓存一致性如何处理失败窗口？', 'again', now - 3_000],
      ['attempt-idempotency-1', 'card-idempotency', '如何设计幂等与补偿？', 'again', now - 2_000],
      ['attempt-idempotency-2', 'card-idempotency', '如何设计幂等与补偿？', 'hard', now - 1_000],
    ].map(([id, cardId, questionText, selfRating, completedAt]) => ({
      id: id as string,
      cardId: cardId as string,
      planId: 'plan-1',
      audioBindings: [],
      answerText: `有效回答 ${id}`,
      selfRating: selfRating as 'again' | 'hard',
      cardSnapshot: {
        cardId: cardId as string,
        contentVersion: 1,
        questionText: questionText as string,
        capturedAt: completedAt as number,
      },
      status: 'completed' as const,
      startedAt: (completedAt as number) - 100,
      completedAt: completedAt as number,
    }));
    const evaluation = {
      id: 'evaluation-1',
      planId: 'plan-1',
      planVersionId: 'version-1',
      windowStartAt: 1,
      windowEndAt: now,
      evaluatedAttemptIds: attempts.map(attempt => attempt.id),
      diagnoses: [
        {
          id: 'repeated-difficulty:card-cache',
          title: '这张卡连续复习仍然吃力',
          detail: '最近两次正式复习都选择了“重来”或“困难”。',
          tone: 'focus' as const,
          source: 'aggregate' as const,
          evidence: [
            { kind: 'practice_attempt' as const, attemptId: 'attempt-cache-1' },
            { kind: 'practice_attempt' as const, attemptId: 'attempt-cache-2' },
            { kind: 'card' as const, cardId: 'card-cache' },
          ],
        },
        {
          id: 'repeated-difficulty:card-idempotency',
          title: '这张卡连续复习仍然吃力',
          detail: '最近两次正式复习都选择了“重来”或“困难”。',
          tone: 'focus' as const,
          source: 'aggregate' as const,
          evidence: [
            { kind: 'practice_attempt' as const, attemptId: 'attempt-idempotency-1' },
            { kind: 'practice_attempt' as const, attemptId: 'attempt-idempotency-2' },
            { kind: 'card' as const, cardId: 'card-idempotency' },
          ],
        },
      ],
      triggerMode: 'automatic' as const,
      triggerReasons: [],
      aiStatus: 'not_requested' as const,
      inputFingerprint: 'fingerprint-1',
      createdAt: now,
    };

    const model = mapReviewPlanBundleToOverview({
      bundle,
      availableBundles: [bundle],
      completeness: { percentage: 100, level: 'complete', missingLabels: [], hasCriticalMissing: false },
      attempts,
      evaluation,
      now,
    });

    expect(model.diagnoses).toEqual([
      expect.objectContaining({
        id: 'repeated-difficulty',
        title: '2 张卡连续复习仍然吃力',
        relatedCards: [
          {
            cardId: 'card-cache',
            title: '缓存一致性如何处理失败窗口？',
            ratingPathLabel: '困难 → 重来',
          },
          {
            cardId: 'card-idempotency',
            title: '如何设计幂等与补偿？',
            ratingPathLabel: '重来 → 困难',
          },
        ],
      }),
    ]);
    expect(evaluation.diagnoses).toHaveLength(2);
  });

  it('只用真实计划结构生成无伪造成长数据的可解释总览', () => {
    const bundle: ReviewPlanVersionBundle = {
      plan: { id: 'plan-1', status: 'active', currentVersionId: 'version-1', graphSchemaVersion: 1, createdAt: 1, updatedAt: 2 },
      version: { id: 'version-1', planId: 'plan-1', versionNumber: 1, proposalArtifactId: 'artifact-1', title: '表达补强', goal: '讲清失败闭环', rationale: '证据不足', durationDays: 14, dailyMinutes: 20, intensity: 'standard', successCriteria: [{ type: 'card_coverage', rate: 1 }], createdBy: 'ai', createdAt: 2 },
      stages: [
        { id: 'stage-1', planVersionId: 'version-1', order: 1, title: '失败边界', objective: '识别失败窗口', focusAreas: ['完整度'], successCriteria: [{ type: 'minimum_attempts', count: 2 }], kind: 'main' },
        { id: 'stage-2', planVersionId: 'version-1', order: 2, title: '验证闭环', objective: '说明验证指标', focusAreas: ['可靠性'], successCriteria: [{ type: 'minimum_attempts', count: 2 }], kind: 'main' },
      ],
      cards: [{ planVersionId: 'version-1', stageId: 'stage-1', cardId: 'card-1', priority: 'high', reason: '关键证据', source: 'existing_card' }],
      newCardIntents: [],
    };
    const model = mapReviewPlanBundleToOverview({
      bundle,
      availableBundles: [bundle],
      completeness: { percentage: 100, level: 'complete', missingLabels: [], hasCriticalMissing: false },
      now: new Date(2026, 6, 23, 12).getTime(),
      queue: {
        id: 'queue-1',
        queueDate: '2026-07-23',
        generatedAt: 3,
        ruleVersion: 'review-queue-v1',
        candidateCount: 2,
        deferredCount: 1,
        items: [
          {
            id: 'queue-card-1',
            queueDate: '2026-07-23',
            cardId: 'card-1',
            planIds: ['plan-1'],
            stageIds: ['stage-1'],
            reasonCodes: ['new_card'],
            availability: 'ready',
            rank: 1,
            estimatedMinutes: 4,
            memoryVersion: 0,
            ruleVersion: 'review-queue-v1',
          },
        ],
      },
      cardTitles: { 'card-1': '缓存一致性如何处理失败窗口？' },
      evaluation: {
        id: 'evaluation-1',
        planId: 'plan-1',
        planVersionId: 'version-1',
        windowStartAt: 2,
        windowEndAt: 3,
        evaluatedAttemptIds: [],
        diagnoses: [
          {
            id: 'queue-overload',
            title: '今日负担已触发顺延保护',
            detail: '一张候选卡已顺延。',
            tone: 'watch',
            source: 'scheduler',
            evidence: [
              {
                kind: 'metric',
                metricId: 'deferred_card_count',
                value: 1,
              },
            ],
          },
        ],
        triggerMode: 'automatic',
        triggerReasons: [],
        aiStatus: 'not_requested',
        inputFingerprint: 'fingerprint-1',
        createdAt: 3,
      },
    });

    expect(model.plan.title).toBe('表达补强');
    expect(model.stages).toHaveLength(2);
    expect(model.stages[0]).toMatchObject({
      focusLabels: ['完整度'],
      completionPolicyLabel: '以下 1 项需全部满足',
      criteria: [
        {
          label: '有效练习',
          currentLabel: '0 次',
          targetLabel: '2 次',
        },
      ],
      cards: [{ cardId: 'card-1', title: '缓存一致性如何处理失败窗口？' }],
    });
    expect(model.futureLoad).toMatchObject({
      status: 'ready',
      forecastBasis: [
        { id: 'daily-budget', value: '20 分钟' },
        { id: 'confirmed-due', value: '0 卡次' },
        { id: 'active-stage', value: '0 张' },
      ],
      days: expect.arrayContaining([
        expect.objectContaining({
          label: '明天',
          confirmedDueCount: 0,
          predictedIntroductionCount: 0,
        }),
      ]),
    });
    expect(model.recentGrowth.points).toEqual([]);
    expect(model.queue).toEqual([
      expect.objectContaining({
        cardId: 'card-1',
        title: '缓存一致性如何处理失败窗口？',
        reasonLabels: ['首次复习'],
      }),
    ]);
    expect(model.queueState).toBe('ready');
    expect(model.queueMessage).toBeUndefined();
    expect(model.scheduleSummary.explanation).toContain(
      '另有 1 张候选卡受每日负担上限顺延'
    );
    expect(model.metrics.every(metric => metric.provenance === 'aggregate')).toBe(true);
    expect(model.diagnoses).toEqual([
      {
        id: 'queue-overload',
        title: '今日负担已触发顺延保护',
        detail: '有 1 张候选卡因每日时间预算顺延，系统会保留顺序并在后续队列继续安排。',
        tone: 'watch',
        provenance: 'scheduler',
      },
    ]);
  });

  it('共享逾期卡说明全部来源计划、超期天数和一次完成同步语义', () => {
    const now = Date.parse('2026-07-26T10:00:00+08:00');
    const buildBundle = (planId: string, title: string) => ({
      plan: {
        id: planId,
        status: 'active' as const,
        currentVersionId: `${planId}-version`,
        graphSchemaVersion: 1,
        createdAt: now - 7 * 86_400_000,
        updatedAt: now,
      },
      version: {
        id: `${planId}-version`,
        planId,
        versionNumber: 1,
        title,
        goal: '稳定掌握',
        rationale: '复盘证据',
        durationDays: 14,
        dailyMinutes: 20,
        intensity: 'standard' as const,
        successCriteria: [{ type: 'card_coverage' as const, rate: 1 }],
        createdBy: 'ai' as const,
        createdAt: now - 7 * 86_400_000,
      },
      stages: [
        {
          id: `${planId}-stage`,
          planVersionId: `${planId}-version`,
          order: 1,
          title: '巩固阶段',
          objective: '巩固共享卡',
          focusAreas: ['完整度'],
          successCriteria: [{ type: 'minimum_attempts' as const, count: 1 }],
          kind: 'main' as const,
        },
      ],
      cards: [
        {
          planVersionId: `${planId}-version`,
          stageId: `${planId}-stage`,
          cardId: 'card-shared',
          priority: 'high' as const,
          reason: '共享薄弱卡',
          source: 'existing_card' as const,
        },
      ],
      newCardIntents: [],
    });
    const current = buildBundle('plan-current', '当前计划');
    const source = buildBundle('plan-source', '系统设计补强');
    const model = mapReviewPlanBundleToOverview({
      bundle: current,
      availableBundles: [current, source],
      completeness: {
        percentage: 100,
        level: 'complete',
        missingLabels: [],
        hasCriticalMissing: false,
      },
      now,
      memoryStates: [
        {
          cardId: 'card-shared',
          state: 'review',
          dueAt: now - 3 * 86_400_000,
          stability: 2,
          difficulty: 5,
          elapsedDays: 3,
          scheduledDays: 2,
          learningSteps: 0,
          repetitions: 1,
          lapses: 0,
          schedulerVersion: 'fsrs-v1',
          version: 1,
        },
      ],
      queue: {
        id: 'queue-shared',
        queueDate: '2026-07-26',
        generatedAt: now,
        ruleVersion: 'review-queue-v1',
        items: [
          {
            id: 'queue-card-shared',
            queueDate: '2026-07-26',
            cardId: 'card-shared',
            planIds: ['plan-current', 'plan-source'],
            stageIds: ['plan-current-stage', 'plan-source-stage'],
            reasonCodes: ['overdue'],
            availability: 'ready',
            availableAt: now - 3 * 86_400_000,
            rank: 1,
            estimatedMinutes: 4,
            memoryVersion: 1,
            ruleVersion: 'review-queue-v1',
          },
        ],
      },
    });

    expect(model.queue[0]?.arrangementExplanation).toBe(
      '这张卡在「当前计划」「系统设计补强」2 个复习计划中已经到期，已超过建议复习时间 3 天。只需完成一次，相关计划会同步更新，不会重复复习。'
    );
  });

  it('只用真实 Attempt、AI 产物和 FSRS 状态聚合练习进度', () => {
    const bundle: ReviewPlanVersionBundle = {
      plan: { id: 'plan-1', status: 'active', currentVersionId: 'version-1', graphSchemaVersion: 1, createdAt: 1, updatedAt: 2 },
      version: { id: 'version-1', planId: 'plan-1', versionNumber: 1, title: '表达补强', goal: '讲清失败闭环', rationale: '证据不足', durationDays: 14, dailyMinutes: 20, intensity: 'standard', successCriteria: [{ type: 'card_coverage', rate: 1 }], createdBy: 'ai', createdAt: 2 },
      stages: [
        { id: 'stage-1', planVersionId: 'version-1', order: 1, title: '失败边界', objective: '识别失败窗口', focusAreas: ['完整度'], successCriteria: [{ type: 'minimum_attempts', count: 1 }], kind: 'main' },
      ],
      cards: [
        { planVersionId: 'version-1', stageId: 'stage-1', cardId: 'card-1', priority: 'high', reason: '关键证据', source: 'existing_card' },
        { planVersionId: 'version-1', stageId: 'stage-1', cardId: 'card-2', priority: 'medium', reason: '补充证据', source: 'existing_card' },
      ],
      newCardIntents: [],
    };
    const now = new Date(2026, 6, 24, 12).getTime();
    const completedAt = now - 86_400_000;
    const model = mapReviewPlanBundleToOverview({
      bundle,
      availableBundles: [bundle],
      completeness: { percentage: 100, level: 'complete', missingLabels: [], hasCriticalMissing: false },
      now,
      attempts: [
        {
          id: 'attempt-1', cardId: 'card-1', planId: 'plan-1',
          answerText: '回答', audioBindings: [],
          cardSnapshot: { cardId: 'card-1', contentVersion: 1, questionText: '问题', capturedAt: completedAt - 1000 },
          status: 'completed', selfRating: 'good',
          aiReviewArtifactId: 'review-1', startedAt: completedAt - 1000, completedAt,
        },
      ],
      reviewsByAttemptId: {
        'attempt-1': {
          version: 2, status: 'ready', generatedAt: completedAt,
          inputCompleteness: 'with_candidate_answer', inputHash: 'hash',
          intent: '考察闭环', expectedCapabilities: [], reviewFocus: '补齐失败边界',
          scoreProfile: {
            rubricVersion: 1, dimensions: {} as never,
            contributions: {} as never, totalScore: 82, scoreBand: 'strong',
          },
        },
      },
      memoryStates: [
        {
          cardId: 'card-1', state: 'review', dueAt: now + 86_400_000,
          stability: 2, difficulty: 5, elapsedDays: 0, scheduledDays: 1,
          learningSteps: 0, repetitions: 1, lapses: 0,
          lastReviewedAt: now, schedulerVersion: 'fsrs-v1', version: 1,
        },
      ],
      reviewLogs: [
        {
          id: 'review-log:attempt-1',
          cardId: 'card-1',
          attemptId: 'attempt-1',
          rating: 'good',
          reviewedAt: now,
          stateBefore: {
            cardId: 'card-1', state: 'learning', dueAt: now,
            stability: 1, difficulty: 5, elapsedDays: 0, scheduledDays: 0,
            learningSteps: 1, repetitions: 0, lapses: 0,
            schedulerVersion: 'fsrs-v1', version: 0,
          },
          stateAfter: {
            cardId: 'card-1', state: 'review', dueAt: now + 86_400_000,
            stability: 2, difficulty: 5, elapsedDays: 0, scheduledDays: 1,
            learningSteps: 0, repetitions: 1, lapses: 0,
            lastReviewedAt: now, schedulerVersion: 'fsrs-v1', version: 1,
          },
          schedulerVersion: 'fsrs-v1',
        },
      ],
    });

    expect(model.metrics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'card-coverage', value: '50%' }),
        expect.objectContaining({ id: 'stage-target', value: '100%' }),
        expect.objectContaining({
          id: 'today-schedule-completion',
          label: '今日安排完成度',
          value: '暂无',
        }),
        expect.objectContaining({ id: 'ai-coverage', value: '100%' }),
      ])
    );
    expect(model.recentGrowth.points).toEqual([
      expect.objectContaining({ id: 'attempt-1', score: 82 }),
    ]);
    expect(model.memoryDistribution.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'new', count: 1 }),
        expect.objectContaining({ id: 'review', count: 1 }),
      ])
    );
    expect(model.stages[0]).toMatchObject({
      progressLabel: '1 / 1 项条件已达成',
      progressPercent: 100,
      status: 'completed',
      criteriaLabels: ['已完成 1 / 1 次有效练习'],
      cardTitles: ['题目内容暂不可用', '题目内容暂不可用'],
    });
    expect(model.plan).toMatchObject({
      completionAvailable: true,
      currentStageLabel: '全部阶段目标已达成',
    });
    expect(model.completionDelta?.memoryTransitionLabel).toBe(
      '学习阶段 → 复习阶段'
    );
    expect(model.completionDelta).toMatchObject({
      aiScore: 82,
      baselineScore: undefined,
      practiceMode: 'scheduled',
    });
  });

  it('按队列读取的记忆版本区分已完成旧排期与再次到期的新排期', () => {
    const now = new Date(2026, 6, 23, 12).getTime();
    const bundle: ReviewPlanVersionBundle = {
      plan: { id: 'plan-1', status: 'active', currentVersionId: 'version-1', graphSchemaVersion: 1, createdAt: 1, updatedAt: 2 },
      version: { id: 'version-1', planId: 'plan-1', versionNumber: 1, title: '表达补强', goal: '稳定作答', rationale: '复盘建议', durationDays: 7, dailyMinutes: 20, intensity: 'standard', successCriteria: [{ type: 'minimum_attempts', count: 1 }], createdBy: 'ai', createdAt: 2 },
      stages: [{ id: 'stage-1', planVersionId: 'version-1', order: 1, title: '巩固', objective: '稳定作答', focusAreas: ['完整度'], successCriteria: [{ type: 'minimum_attempts', count: 1 }], kind: 'main' }],
      cards: [{ planVersionId: 'version-1', stageId: 'stage-1', cardId: 'card-1', priority: 'high', reason: '到期巩固', source: 'existing_card' }],
      newCardIntents: [],
    };
    const attempt = {
      id: 'attempt-1',
      cardId: 'card-1',
      planId: 'plan-1',
      answerText: '回答',
      audioBindings: [],
      cardSnapshot: { cardId: 'card-1', contentVersion: 1, questionText: '问题', capturedAt: now },
      status: 'completed' as const,
      selfRating: 'again' as const,
      startedAt: now - 1_000,
      completedAt: now,
    };
    const stateBefore = {
      cardId: 'card-1',
      state: 'learning' as const,
      dueAt: now,
      stability: 1,
      difficulty: 5,
      elapsedDays: 0,
      scheduledDays: 0,
      learningSteps: 1,
      repetitions: 0,
      lapses: 0,
      schedulerVersion: 'fsrs-v1',
      version: 1,
    };
    const stateAfter = {
      ...stateBefore,
      dueAt: now,
      learningSteps: 2,
      repetitions: 1,
      lastReviewedAt: now,
      version: 2,
    };
    const baseInput = {
      bundle,
      availableBundles: [bundle],
      completeness: { percentage: 100, level: 'complete' as const, missingLabels: [], hasCriticalMissing: false },
      now,
      attempts: [attempt],
      memoryStates: [stateAfter],
      reviewLogs: [{
        id: 'log-1',
        cardId: 'card-1',
        attemptId: 'attempt-1',
        rating: 'again' as const,
        reviewedAt: now,
        stateBefore,
        stateAfter,
        schedulerVersion: 'fsrs-v1',
      }],
      cardTitles: { 'card-1': '问题' },
    };
    const makeQueue = (/** 队列生成时读取的记忆状态版本。 */ memoryVersion: number) => ({
      id: `queue-${memoryVersion}`,
      queueDate: '2026-07-23',
      generatedAt: now,
      ruleVersion: 'review-queue-v1',
      items: [{
        id: `queue-card-${memoryVersion}`,
        queueDate: '2026-07-23',
        cardId: 'card-1',
        planIds: ['plan-1'],
        stageIds: ['stage-1'],
        reasonCodes: ['due' as const],
        availability: 'ready' as const,
        availableAt: now,
        rank: 1,
        estimatedMinutes: 4,
        memoryVersion,
        ruleVersion: 'review-queue-v1',
      }],
    });

    const regenerated = mapReviewPlanBundleToOverview({
      ...baseInput,
      queue: makeQueue(2),
    });
    expect(regenerated.todayActivity).toEqual({
      cardCount: 1,
      practiceCount: 1,
      progressedCriteriaCount: 1,
      records: [
        {
          id: 'today-card-1',
          cardId: 'card-1',
          title: '问题',
          resultTones: ['again'],
          practiceCount: 1,
        },
      ],
    });
    expect(regenerated.queue[0]).toMatchObject({
      status: 'completed_today',
      scheduleAt: now,
      scheduleLabel: expect.stringContaining('下次'),
      reasonLabels: [],
    });
    expect(regenerated.queueState).toBe('completed');
    expect(regenerated.nextAction).toMatchObject({
      state: 'waiting',
      title: '当前没有到期卡',
      action: 'consolidation',
      actionLabel: '开始巩固练习',
    });

    const stale = mapReviewPlanBundleToOverview({
      ...baseInput,
      queue: makeQueue(1),
    });
    expect(stale.queue[0]).toMatchObject({
      status: 'completed_today',
      reasonLabels: [],
      scheduleAt: now,
    });
    expect(stale.queue[0]?.scheduleLabel).toContain('下次');
    expect(stale.queueState).toBe('completed');

    const tomorrow = now + 86_400_000;
    const futureScheduled = mapReviewPlanBundleToOverview({
      ...baseInput,
      memoryStates: [{ ...stateAfter, dueAt: tomorrow }],
      reviewLogs: [
        {
          ...baseInput.reviewLogs[0],
          stateAfter: { ...stateAfter, dueAt: tomorrow },
        },
      ],
      queue: makeQueue(1),
    });
    expect(futureScheduled.queue[0]?.arrangementExplanation).toContain(
      '7 月 24 日 12:00'
    );
    expect(futureScheduled.queue[0]?.arrangementExplanation).not.toContain(
      '今天 12:00'
    );
    expect(futureScheduled.completionDelta?.nextReviewLabel).toBe(
      '7 月 24 日 12:00'
    );

    const waiting = mapReviewPlanBundleToOverview({
      ...baseInput,
      bundle: {
        ...bundle,
        stages: [
          ...bundle.stages,
          {
            id: 'stage-2',
            planVersionId: 'version-1',
            order: 2,
            title: '进阶巩固',
            objective: '进入后续训练',
            focusAreas: ['清晰度'],
            successCriteria: [{ type: 'minimum_attempts', count: 1 }],
            kind: 'main',
          },
        ],
        cards: [
          ...bundle.cards,
          {
            planVersionId: 'version-1',
            stageId: 'stage-2',
            cardId: 'card-2',
            priority: 'medium',
            reason: '稍后巩固',
            source: 'existing_card',
          },
          {
            planVersionId: 'version-1',
            stageId: 'stage-2',
            cardId: 'card-3',
            priority: 'medium',
            reason: '未来排期',
            source: 'existing_card',
          },
        ],
      },
      queue: {
        ...makeQueue(1),
        items: [
          ...makeQueue(1).items,
          {
            id: 'queue-card-later',
            queueDate: '2026-07-23',
            cardId: 'card-2',
            planIds: ['plan-1'],
            stageIds: ['stage-2'],
            reasonCodes: ['near_due', 'stage_priority'],
            availability: 'later',
            availableAt: now + 60_000,
            rank: 2,
            estimatedMinutes: 4,
            memoryVersion: 0,
            ruleVersion: 'review-queue-v1',
          },
          {
            id: 'queue-card-scheduled',
            queueDate: '2026-07-23',
            cardId: 'card-3',
            planIds: ['plan-1'],
            stageIds: ['stage-2'],
            reasonCodes: ['scheduled'],
            availability: 'later',
            availableAt: now + 2 * 86_400_000,
            rank: 3,
            estimatedMinutes: 4,
            memoryVersion: 0,
            ruleVersion: 'review-queue-v1',
          },
        ],
      },
      cardTitles: { 'card-1': '问题一', 'card-2': '问题二', 'card-3': '问题三' },
    });
    expect(waiting.queue).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          cardId: 'card-1',
          status: 'completed_today',
        }),
        expect.objectContaining({
          cardId: 'card-2',
          availability: 'later',
          status: 'pending',
          reasonLabels: ['稍后可复习', '阶段补强'],
          stageLabel: '第 2 阶段 · 进阶巩固',
        }),
        expect.objectContaining({
          cardId: 'card-3',
          availability: 'later',
          status: 'pending',
          reasonLabels: ['后续排期'],
          arrangementExplanation:
            '这张卡的正式复习时间在未来，保留在后续排期中，不提前进入当前复习。',
          stageLabel: '第 2 阶段 · 进阶巩固',
        }),
      ])
    );
    expect(waiting.queueState).toBe('waiting');
    expect(waiting.nextAction).toMatchObject({
      action: 'consolidation',
      actionLabel: '开始巩固练习',
    });
    expect(waiting.scheduleSummary.earlyExposureCount).toBe(0);
    expect(waiting.scheduleSummary.explanation).not.toContain('提前接触');

    const refreshedWithoutCompletedCard = mapReviewPlanBundleToOverview({
      ...baseInput,
      queue: {
        ...makeQueue(2),
        items: [],
      },
    });
    expect(refreshedWithoutCompletedCard.queue).toEqual([
      expect.objectContaining({
        cardId: 'card-1',
        status: 'completed_today',
        selfRatingLabel: '需要重来',
        memoryLabel: '学习中',
        scheduleAt: now,
        completedAtLabel: '今天 12:00',
        arrangementExplanation: '这张卡已再次到达建议复习时间，可继续复习。',
      }),
    ]);

    const completedWithoutMemory = mapReviewPlanBundleToOverview({
      ...baseInput,
      memoryStates: [],
      reviewLogs: [],
      queue: {
        ...makeQueue(2),
        items: [],
      },
    });
    expect(completedWithoutMemory.queue[0]).toMatchObject({
      scheduleAt: undefined,
      arrangementExplanation:
        '本次完成记录缺少 FSRS 排期，无法显示下次复习时间。',
    });
  });
});

describe('mapReviewPlanGenerationJobToOverview', () => {
  it('生成失败时保留完整度、缺失项和重新生成入口所需状态', () => {
    const model = mapReviewPlanGenerationJobToOverview({
      job: {
        id: 'job-1', requestId: 'request-1', planId: 'plan-1',
        directionProposalId: 'direction-1', destination: { kind: 'new_plan' },
        cards: [], status: 'failed', attempt: 1,
        missingLabels: ['训练阶段'], completenessPercentage: 62,
        createdAt: 1, updatedAt: 2,
      },
      title: '系统设计补强',
      goal: '补齐失败边界和证据表达',
      availablePlans: [],
    });

    expect(model.plan.status).toBe('generation_failed');
    expect(model.completeness).toEqual({
      status: 'available', percentage: 62, level: 'blocked',
      missingLabels: ['训练阶段'],
    });
    expect(model.queueMessage).toContain('重新生成');
  });

  it('生成取消时保留方向草稿但明确区分取消终态', () => {
    const model = mapReviewPlanGenerationJobToOverview({
      job: {
        id: 'job-cancelled',
        requestId: 'request-cancelled',
        planId: 'plan-cancelled',
        destination: { kind: 'new_plan' },
        cards: [],
        status: 'cancelled',
        attempt: 1,
        missingLabels: [],
        errorCode: 'review_plan_generation_cancelled',
        createdAt: 1,
        updatedAt: 2,
      },
      title: '系统设计补强',
      goal: '补齐失败边界和证据表达',
      availablePlans: [],
    });

    expect(model.status).toBe('error');
    expect(model.plan.status).toBe('generation_cancelled');
    expect(model.plan.statusLabel).toBe('生成已取消');
    expect(model.completeness).toMatchObject({
      status: 'unavailable',
      message: '本次生成已取消，方向和卡片选择仍已保留。',
    });
  });

  it('生成失败时仍在正常总览结构中展示最近一次部分阶段', () => {
    const model = mapReviewPlanGenerationJobToOverview({
      job: {
        id: 'job-partial', requestId: 'request-partial', planId: 'plan-partial',
        destination: { kind: 'new_plan' }, cards: [
          { cardId: 'card-1', questionTitle: '缓存一致性', reviewFocus: '失败窗口', priority: 'high' },
          { cardId: 'card-2', questionTitle: '消息补偿', reviewFocus: '验证闭环', priority: 'medium' },
        ], status: 'failed', attempt: 1,
        missingLabels: ['卡片阶段归属'], completenessPercentage: 85,
        proposalArtifactId: 'artifact-partial', createdAt: 1, updatedAt: 2,
      },
      proposal: {
        title: '失败恢复训练', goal: '讲清失败闭环', rationale: '本轮证据',
        suggestedDurationDays: 7, suggestedDailyMinutes: 30,
        stages: [{
          order: 1, title: '失败边界', objective: '识别失败窗口',
          focusAreas: ['完整度'], relatedEvidenceIds: ['Q1'],
          successCriteria: [{ type: 'card_coverage', rate: 1 }],
        }],
        cardAssignments: [
          { evidenceId: 'Q1', stageOrder: 1, priority: 'high', reason: '关键缺口' },
        ],
        newCardIntents: [], successCriteria: [{ type: 'card_coverage', rate: 1 }],
      },
      title: '系统设计补强',
      goal: '补齐失败边界和证据表达',
      availablePlans: [],
    });

    expect(model.plan.title).toBe('失败恢复训练');
    expect(model.stages).toEqual([
      expect.objectContaining({
        title: '失败边界',
        detailStatus: 'partial',
        cards: [expect.objectContaining({ title: '缓存一致性' })],
      }),
    ]);
    expect(model.statusMessage).toContain('消息补偿');
  });
});
