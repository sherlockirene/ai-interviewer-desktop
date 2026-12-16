// FSRS 适配器必须把四级自评映射为可持久化记忆状态。
import { describe, expect, it } from 'vitest';
import { ReviewFsrsScheduler } from '../ReviewFsrsScheduler';

describe('ReviewFsrsScheduler', () => {
  it('标准强度首次正式复习使用长回答的天级混合排期', () => {
    const scheduler = new ReviewFsrsScheduler();
    const reviewedAt = 1_784_745_600_000;
    const results = (['again', 'hard', 'good', 'easy'] as const).map(
      rating =>
        scheduler.review({
          cardId: `card-${rating}`,
          attemptId: `attempt-${rating}`,
          rating,
          reviewedAt,
          intensity: 'standard',
        })
    );

    expect(results.map(result => result.stateAfter.state)).toEqual([
      'review',
      'review',
      'review',
      'review',
    ]);
    expect(results.map(result => result.stateAfter.scheduledDays)).toEqual([
      1, 2, 3, 8,
    ]);
    expect(results.map(result => result.stateAfter.learningSteps)).toEqual([
      0, 0, 0, 0,
    ]);
  });

  it('更高复习强度使用更高保持率并缩短正式复习间隔', () => {
    const scheduler = new ReviewFsrsScheduler();
    const reviewedAt = 1_784_745_600_000;
    const scheduledDays = (
      ['light', 'standard', 'intensive'] as const
    ).map(
      intensity =>
        scheduler.review({
          cardId: `card-${intensity}`,
          attemptId: `attempt-${intensity}`,
          rating: 'easy',
          reviewedAt,
          intensity,
        }).stateAfter.scheduledDays
    );

    expect(scheduledDays[0]).toBeGreaterThan(scheduledDays[1] ?? 0);
    expect(scheduledDays[1]).toBeGreaterThan(scheduledDays[2] ?? 0);
  });

  it('已有巩固状态失败后累计遗忘次数但仍保持天级正式排期', () => {
    const scheduler = new ReviewFsrsScheduler();
    const reviewedAt = 1_784_745_600_000;
    const learned = scheduler.review({
      cardId: 'card-1',
      attemptId: 'attempt-1',
      rating: 'easy',
      reviewedAt,
    });

    const forgotten = scheduler.review({
      cardId: 'card-1',
      attemptId: 'attempt-2',
      rating: 'again',
      reviewedAt: learned.stateAfter.dueAt,
      current: learned.stateAfter,
    });

    expect(forgotten.stateBefore.state).toBe('review');
    expect(forgotten.stateAfter.state).toBe('review');
    expect(forgotten.stateAfter.learningSteps).toBe(0);
    expect(forgotten.stateAfter.lapses).toBe(
      forgotten.stateBefore.lapses + 1
    );
  });

  it('首次掌握后生成未来到期时间和可解释状态版本', () => {
    const scheduler = new ReviewFsrsScheduler();
    const reviewedAt = 1_784_745_600_000;

    const result = scheduler.review({
      cardId: 'card-1',
      attemptId: 'attempt-1',
      rating: 'good',
      reviewedAt,
    });

    expect(result.stateBefore.state).toBe('new');
    expect(result.stateAfter.dueAt).toBeGreaterThan(reviewedAt);
    expect(result.stateAfter.repetitions).toBe(1);
    expect(result.stateAfter.schedulerVersion).toContain('fsrs');
    expect(result.log.attemptId).toBe('attempt-1');
  });

  it('连续复习时从已持久化状态继续计算并递增版本', () => {
    const scheduler = new ReviewFsrsScheduler();
    const first = scheduler.review({
      cardId: 'card-1',
      attemptId: 'attempt-1',
      rating: 'good',
      reviewedAt: 1_784_745_600_000,
    });

    const second = scheduler.review({
      cardId: 'card-1',
      attemptId: 'attempt-2',
      rating: 'easy',
      reviewedAt: first.stateAfter.dueAt,
      current: first.stateAfter,
    });

    expect(second.stateBefore.state).toBe(first.stateAfter.state);
    expect(second.stateAfter.version).toBe(2);
    expect(second.stateAfter.repetitions).toBe(2);
  });
});
