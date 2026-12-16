import { describe, expect, it } from 'vitest';
import type { ReviewPracticeSession } from 'shared/review-plan/types';
import {
  advanceInlineReviewPracticeQueue,
  buildReviewPracticeResumeRequest,
  canStartReviewPlanConsolidation,
  canResumeReviewPlanSession,
  canUseResumableReviewPlanSession,
  selectResumableDraftReviewQueueItems,
  selectStartableReviewQueueItems,
} from '../ReviewPlanOverview.container';

const session: ReviewPracticeSession = {
  sessionId: 'session-1',
  planId: 'plan-1',
  planVersionId: 'version-1',
  practiceMode: 'scheduled',
  queueItems: [
    {
      id: 'scheduled:card-1',
      cardId: 'card-1',
      practiceMode: 'scheduled',
    },
    {
      id: 'scheduled:card-2',
      cardId: 'card-2',
      practiceMode: 'scheduled',
    },
    {
      id: 'reinforcement:attempt-1',
      cardId: 'card-1',
      practiceMode: 'reinforcement',
      sourceAttemptId: 'attempt-1',
    },
  ],
  currentIndex: 1,
  status: 'active',
  startedAt: 10,
  updatedAt: 20,
};

describe('ReviewPlanOverview resume request', () => {
  it('内联复习的重来卡插入可提前复习卡之前，且同一张卡只补一次', () => {
    const result = advanceInlineReviewPracticeQueue({
      queueItems: [
        {
          id: 'today:card-1',
          cardId: 'card-1',
          practiceMode: 'scheduled',
          recommendation: { kind: 'today', dayIndex: 1 },
        },
        {
          id: 'ahead:card-2',
          cardId: 'card-2',
          practiceMode: 'scheduled',
          recommendation: { kind: 'ahead', dayIndex: 2 },
        },
      ],
      currentIndex: 0,
      practiceMode: 'scheduled',
      completedAttempt: {
        id: 'attempt-card-1',
        cardId: 'card-1',
        selfRating: 'again',
      },
    });

    expect(result.queueItems.map(item => item.cardId)).toEqual([
      'card-1',
      'card-1',
      'card-2',
    ]);
    expect(result.queueItems[1]).toMatchObject({
      practiceMode: 'reinforcement',
      sourceAttemptId: 'attempt-card-1',
    });

    const repeated = advanceInlineReviewPracticeQueue({
      ...result,
      queueItems: result.queueItems.map(({ sourceAttemptId: _sourceAttemptId, ...item }) => item),
      currentIndex: 1,
      practiceMode: 'reinforcement',
      completedAttempt: {
        id: 'attempt-card-1-reinforcement',
        cardId: 'card-1',
        selfRating: 'again',
      },
    });
    expect(repeated.queueItems.map(item => item.cardId)).toEqual([
      'card-1',
      'card-1',
      'card-2',
    ]);
  });

  it('开始正式复习时先锁定建议今日卡，今日完成后才开放提前卡', () => {
    const items = [
      {
        id: 'today-1',
        cardId: 'card-1',
        recommendation: { kind: 'today' as const, dayIndex: 1 },
      },
      {
        id: 'ahead-1',
        cardId: 'card-2',
        recommendation: { kind: 'ahead' as const, dayIndex: 2 },
      },
    ];

    expect(selectStartableReviewQueueItems(items)).toEqual([items[0]]);
    expect(
      selectStartableReviewQueueItems([items[1]]).map(item => item.cardId)
    ).toEqual(['card-2']);
  });

  it('恢复今日草稿时不把可提前卡混入同一轮队列', () => {
    const items = [
      {
        id: 'today-1',
        cardId: 'card-1',
        recommendation: { kind: 'today' as const, dayIndex: 1 },
      },
      {
        id: 'ahead-1',
        cardId: 'card-2',
        recommendation: { kind: 'ahead' as const, dayIndex: 2 },
      },
    ];

    expect(
      selectResumableDraftReviewQueueItems(items, 'card-1')
    ).toEqual([items[0]]);
  });

  it('恢复提前草稿时只保留可提前复习队列', () => {
    const items = [
      {
        id: 'today-1',
        cardId: 'card-1',
        recommendation: { kind: 'today' as const, dayIndex: 1 },
      },
      {
        id: 'ahead-1',
        cardId: 'card-2',
        recommendation: { kind: 'ahead' as const, dayIndex: 2 },
      },
      {
        id: 'ahead-2',
        cardId: 'card-3',
        recommendation: { kind: 'ahead' as const, dayIndex: 3 },
      },
    ];

    expect(
      selectResumableDraftReviewQueueItems(items, 'card-2')
    ).toEqual([items[1], items[2]]);
  });

  it('草稿卡暂未出现在快照时仍按当前唯一可用分段恢复', () => {
    const items = [
      {
        id: 'ahead-1',
        cardId: 'card-2',
        recommendation: { kind: 'ahead' as const, dayIndex: 2 },
      },
    ];

    expect(
      selectResumableDraftReviewQueueItems(items, 'card-missing')
    ).toEqual(items);
  });

  it('草稿卡暂未出现在快照且今日与提前分段并存时不猜测恢复分段', () => {
    const items = [
      {
        id: 'today-1',
        cardId: 'card-1',
        recommendation: { kind: 'today' as const, dayIndex: 1 },
      },
      {
        id: 'ahead-1',
        cardId: 'card-2',
        recommendation: { kind: 'ahead' as const, dayIndex: 2 },
      },
    ];

    expect(
      selectResumableDraftReviewQueueItems(items, 'card-missing')
    ).toEqual([]);
  });

  it('活动会话没有当前草稿时仍保留冻结队列，交给会话服务按游标继续', () => {
    expect(
      buildReviewPracticeResumeRequest({
        session,
      })
    ).toEqual({
      kind: 'resume',
      planId: 'plan-1',
      planVersionId: 'version-1',
      practiceMode: 'scheduled',
      orderedCardIds: ['card-1', 'card-2', 'card-1'],
      orderedQueueItems: session.queueItems,
    });
  });

  it('模拟考试活动会话恢复时保留考试模式和完整锁定卡片集合', () => {
    const examSession: ReviewPracticeSession = {
      ...session,
      sessionId: 'exam-session-1',
      practiceMode: 'exam',
      queueItems: [
        {
          id: 'exam:card-1',
          cardId: 'card-1',
          practiceMode: 'exam',
        },
        {
          id: 'exam:card-2',
          cardId: 'card-2',
          practiceMode: 'exam',
        },
      ],
      currentIndex: 1,
    };

    expect(
      buildReviewPracticeResumeRequest({ session: examSession })
    ).toEqual({
      kind: 'resume',
      planId: 'plan-1',
      planVersionId: 'version-1',
      practiceMode: 'exam',
      orderedCardIds: ['card-1', 'card-2'],
      orderedQueueItems: examSession.queueItems,
      examCardIds: ['card-1', 'card-2'],
    });
  });

  it('重点强化阶段没有当前卡时允许开始不改变阶段的巩固一轮', () => {
    expect(
      canStartReviewPlanConsolidation({
        planStatus: 'active',
        structureReady: true,
        trainingStage: 'focus',
        nextAction: 'consolidation',
      })
    ).toBe(true);
  });

  it('通关后即使计划已标记完成，仍允许开始巩固一轮', () => {
    expect(
      canStartReviewPlanConsolidation({
        planStatus: 'completed',
        structureReady: true,
        trainingStage: 'completed',
        nextAction: 'completed',
      })
    ).toBe(true);
  });

  it('通关计划已有未完成巩固会话时允许继续，但不允许恢复考试或正式复习', () => {
    expect(
      canResumeReviewPlanSession({
        planStatus: 'completed',
        practiceMode: 'consolidation',
        trainingStage: 'completed',
      })
    ).toBe(true);
    expect(
      canResumeReviewPlanSession({
        planStatus: 'completed',
        practiceMode: 'exam',
        trainingStage: 'completed',
      })
    ).toBe(false);
    expect(
      canResumeReviewPlanSession({
        planStatus: 'active',
        practiceMode: 'consolidation',
        trainingStage: 'focus',
      })
    ).toBe(false);
    expect(
      canResumeReviewPlanSession({
        planStatus: 'active',
        practiceMode: 'scheduled',
        trainingStage: 'focus',
      })
    ).toBe(true);
  });

  it('阶段二存在旧巩固会话时，不把它当成可恢复会话', () => {
    expect(
      canUseResumableReviewPlanSession({
        hasResumableSession: true,
        resumableSessionCanResume: false,
        planIsExecutable: true,
        hasResumableAttempt: false,
      })
    ).toBe(false);
  });

  it('旧巩固会话无效但存在正式草稿时，仍保留正式复习恢复入口', () => {
    expect(
      canUseResumableReviewPlanSession({
        hasResumableSession: true,
        resumableSessionCanResume: false,
        planIsExecutable: true,
        hasResumableAttempt: true,
      })
    ).toBe(true);
  });
});
