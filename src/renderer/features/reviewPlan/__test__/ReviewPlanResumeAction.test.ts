import { describe, expect, it, vi } from 'vitest';
import type {
  DailyQueueItem,
  PracticeAttempt,
  ReviewPracticeSession,
} from 'shared/review-plan/types';
import { createReviewPlanResumeAction } from '../ReviewPlanResumeAction';

const activeSession = {
  sessionId: 'session-1',
  planId: 'plan-1',
  planVersionId: 'version-1',
  practiceMode: 'reinforcement',
  queueItems: [
    { id: 'queue-1', cardId: 'card-1', practiceMode: 'reinforcement' },
    { id: 'queue-2', cardId: 'card-2', practiceMode: 'reinforcement' },
  ],
  currentIndex: 1,
  status: 'active',
  startedAt: 1,
  updatedAt: 2,
} as ReviewPracticeSession;

const queueItems = [
  {
    id: 'queue-today',
    cardId: 'card-today',
    reasonCodes: [],
    recommendation: { kind: 'today', dayIndex: 1 },
    practiceMode: 'scheduled',
  },
  {
    id: 'queue-ahead',
    cardId: 'card-ahead',
    reasonCodes: [],
    recommendation: { kind: 'ahead', dayIndex: 2 },
    practiceMode: 'scheduled',
  },
] satisfies Array<
  Pick<
    DailyQueueItem,
    'id' | 'cardId' | 'reasonCodes' | 'recommendation' | 'practiceMode'
  >
>;

describe('createReviewPlanResumeAction', () => {
  it('优先恢复持久化会话，不按刷新后的队列重建顺序', () => {
    const onOpenPractice = vi.fn();
    const action = createReviewPlanResumeAction({
      completenessReady: true,
      dismissReminder: vi.fn(),
      onOpenPractice,
      planIsExecutable: true,
      resumableSession: activeSession,
      resumableSessionCanResume: true,
      selectedPlanId: 'plan-1',
      selectedPlanVersionId: 'version-1',
      setParams: vi.fn(),
    });

    action();

    expect(onOpenPractice).toHaveBeenCalledWith({
      kind: 'resume',
      planId: 'plan-1',
      planVersionId: 'version-1',
      practiceMode: 'reinforcement',
      orderedCardIds: ['card-1', 'card-2'],
      orderedQueueItems: activeSession.queueItems,
    });
  });

  it('没有活动会话时只恢复草稿所属的建议分段', () => {
    const setParams = vi.fn();
    const draft = {
      id: 'attempt-1',
      cardId: 'card-ahead',
      status: 'draft',
    } as PracticeAttempt;
    const action = createReviewPlanResumeAction({
      completenessReady: true,
      dismissReminder: vi.fn(),
      planIsExecutable: true,
      readyQueueItems: queueItems,
      resumableAttempt: draft,
      resumableSessionCanResume: false,
      selectedPlanId: 'plan-1',
      selectedPlanVersionId: 'version-1',
      setParams,
    });

    action();

    expect(setParams).toHaveBeenCalledWith({
      planId: 'plan-1',
      mode: 'practice',
      cardId: 'card-ahead',
      queueCards: 'card-ahead',
    });
  });
});
