import { describe, expect, it, vi } from 'vitest';
import type {
  DailyQueueItem,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { createReviewPlanStartAction } from '../ReviewPlanStartAction';

const bundle = {
  plan: { id: 'plan-1' },
  version: { id: 'version-1' },
} as ReviewPlanVersionBundle;

const queueItems: Array<
  Pick<
    DailyQueueItem,
    'id' | 'cardId' | 'practiceMode' | 'reasonCodes' | 'recommendation'
  >
> = [
  {
    id: 'queue-1',
    cardId: 'card-1',
    practiceMode: 'reinforcement',
    reasonCodes: [],
  },
  {
    id: 'queue-2',
    cardId: 'card-2',
    practiceMode: 'reinforcement',
    reasonCodes: [],
  },
];

describe('createReviewPlanStartAction', () => {
  it('正式入口锁定队列顺序并保留每张卡的练习模式', async () => {
    const onOpenPractice = vi.fn();
    const action = createReviewPlanStartAction({
      dismissReminder: vi.fn(),
      facade: { savePracticeAttempt: vi.fn() },
      formalDrafts: [],
      onOpenPractice,
      selectedBundle: bundle,
      selectedPlanIsExecutable: true,
      selectedTrainingPath: { action: 'practice', examCardIds: [] },
      setParams: vi.fn(),
      startableCardIds: ['card-1', 'card-2'],
      startableQueueItems: queueItems,
    });

    await action();

    expect(onOpenPractice).toHaveBeenCalledWith({
      kind: 'start',
      planId: 'plan-1',
      planVersionId: 'version-1',
      practiceMode: 'reinforcement',
      orderedCardIds: ['card-1', 'card-2'],
      orderedQueueItems: [
        {
          id: 'queue-1',
          cardId: 'card-1',
          practiceMode: 'reinforcement',
          recommendation: undefined,
        },
        {
          id: 'queue-2',
          cardId: 'card-2',
          practiceMode: 'reinforcement',
          recommendation: undefined,
        },
      ],
    });
  });

  it('模拟考试入口只锁定训练路径给出的全卡集合', async () => {
    const onOpenPractice = vi.fn();
    const action = createReviewPlanStartAction({
      dismissReminder: vi.fn(),
      facade: { savePracticeAttempt: vi.fn() },
      formalDrafts: [],
      onOpenPractice,
      selectedBundle: bundle,
      selectedPlanIsExecutable: true,
      selectedTrainingPath: {
        action: 'exam',
        examCardIds: ['card-2', 'card-1'],
      },
      setParams: vi.fn(),
      startableCardIds: ['card-1'],
      startableQueueItems: [queueItems[0]],
    });

    await action();

    expect(onOpenPractice).toHaveBeenCalledWith({
      kind: 'exam',
      planId: 'plan-1',
      planVersionId: 'version-1',
      practiceMode: 'exam',
      orderedCardIds: ['card-2', 'card-1'],
      orderedQueueItems: undefined,
      examCardIds: ['card-2', 'card-1'],
    });
  });
});
