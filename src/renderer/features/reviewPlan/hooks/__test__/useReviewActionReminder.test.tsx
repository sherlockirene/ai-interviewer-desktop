// @vitest-environment jsdom
// 全局提醒必须沿用当前训练动作，不把模拟考试误报成普通复习。
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useReviewActionReminder } from '../useReviewActionReminder';

describe('useReviewActionReminder', () => {
  it('模拟考试已解锁且有考试卡时，把提醒动作标记为考试', async () => {
    const { result } = renderHook(() =>
      useReviewActionReminder({
        planId: 'plan-exam',
        isPracticing: false,
        isBlocked: false,
        readyCardIds: ['card-1', 'card-2'],
        trainingAction: 'exam',
      })
    );

    await waitFor(() =>
      expect(result.current.reminder).toMatchObject({
        kind: 'ready',
        trainingAction: 'exam',
      })
    );
  });
});
