import { describe, expect, it, vi } from 'vitest';
import type {
  DailyQueueItem,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import type { SettleAndSaveReviewPlanExamInput } from '../reviewPlanExamSettlement';
import { createReviewPlanPracticeAdvance } from '../ReviewPlanPracticeAdvance';

vi.mock('../reviewPlanExamSettlement', () => ({
  getReviewPlanExamCardFacts: () => ({
    planCardIds: ['card-1', 'card-2'],
    highPriorityCardIds: ['card-1'],
  }),
  settleAndSaveReviewPlanExam: vi.fn().mockResolvedValue({ id: 'exam-1' }),
}));

const bundle = {} as ReviewPlanVersionBundle;
const facade = {} as SettleAndSaveReviewPlanExamInput['facade'];

const queueItems: Array<
  Pick<
    DailyQueueItem,
    'id' | 'cardId' | 'practiceMode' | 'recommendation' | 'availability'
  >
> = [
  { id: 'queue-1', cardId: 'card-1', practiceMode: 'scheduled', availability: 'ready' },
  { id: 'queue-2', cardId: 'card-2', practiceMode: 'scheduled', availability: 'ready' },
];

describe('createReviewPlanPracticeAdvance', () => {
  it('正式复习选择重来时保留一次队尾补强并推进下一张', async () => {
    const setParams = vi.fn();
    const loadSafely = vi.fn().mockResolvedValue(undefined);
    const advance = createReviewPlanPracticeAdvance({
      currentPracticeMode: 'scheduled',
      currentQueueIndex: 0,
      facade,
      loadSafely,
      onFreshAttempt: vi.fn(),
      practiceMode: 'scheduled',
      selectedBundle: bundle,
      selectedPlanId: 'plan-1',
      selectedPlanVersionId: 'version-1',
      selectedQueueCardIds: ['card-1', 'card-2'],
      setParams,
      queueItems,
    });

    await advance(undefined, {
      id: 'attempt-1',
      cardId: 'card-1',
      selfRating: 'again',
    });

    expect(loadSafely).toHaveBeenCalledTimes(1);
    expect(setParams).toHaveBeenCalledWith({
      planId: 'plan-1',
      mode: 'practice',
      cardId: 'card-2',
      queueIndex: '1',
      queueCards: 'card-1,card-2,card-1',
    });
  });

  it('考试最后一张完成后结算并返回总览', async () => {
    const setParams = vi.fn();
    const loadSafely = vi.fn().mockResolvedValue(undefined);
    const advance = createReviewPlanPracticeAdvance({
      currentPracticeMode: 'exam',
      currentQueueIndex: 1,
      facade,
      loadSafely,
      onFreshAttempt: vi.fn(),
      practiceMode: 'exam',
      practiceSessionStartedAt: 100,
      selectedBundle: bundle,
      selectedPlanId: 'plan-1',
      selectedPlanVersionId: 'version-1',
      selectedQueueCardIds: ['card-1', 'card-2'],
      setParams,
      queueItems,
    });

    await advance(undefined, {
      id: 'attempt-2',
      cardId: 'card-2',
      selfRating: 'good',
      startedAt: 200,
    });

    expect(loadSafely).toHaveBeenCalledTimes(1);
    expect(setParams).toHaveBeenLastCalledWith({ planId: 'plan-1' });
  });
});
