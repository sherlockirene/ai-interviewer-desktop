import { describe, expect, it } from 'vitest';
import { resolveReviewEntryAction } from '../reviewActionDescriptor';

describe('resolveReviewEntryAction', () => {
  it('没有活动会话且有建议今日卡时开始今日批次', () => {
    expect(
      resolveReviewEntryAction({
        hasAheadReady: true,
        hasResumableAttempt: false,
        hasResumableSession: false,
        hasTodayReady: true,
      })
    ).toBe('start-today');
  });

  it('没有建议今日卡且只有提前卡时开始后续批次', () => {
    expect(
      resolveReviewEntryAction({
        hasAheadReady: true,
        hasResumableAttempt: false,
        hasResumableSession: false,
        hasTodayReady: false,
      })
    ).toBe('start-ahead');
  });

  it('活动会话只剩提前卡时继续后续批次', () => {
    expect(
      resolveReviewEntryAction({
        hasAheadReady: true,
        hasResumableAttempt: false,
        hasResumableSession: true,
        resumableSessionSegment: 'ahead',
        hasTodayReady: false,
      })
    ).toBe('continue-ahead');
  });

  it('活动会话仍有今日批次时继续当前批次', () => {
    expect(
      resolveReviewEntryAction({
        hasAheadReady: true,
        hasResumableAttempt: false,
        hasResumableSession: true,
        resumableSessionSegment: 'today',
        hasTodayReady: true,
      })
    ).toBe('continue-today');
  });

  it('没有任何立即卡时仍返回可执行的今日入口，避免出现无入口状态', () => {
    expect(
      resolveReviewEntryAction({
        hasAheadReady: false,
        hasResumableAttempt: false,
        hasResumableSession: false,
        hasTodayReady: false,
      })
    ).toBe('start-today');
  });

  it('未完成草稿优先于新队列，并沿用当前会话分段', () => {
    expect(
      resolveReviewEntryAction({
        hasAheadReady: true,
        hasResumableAttempt: true,
        hasResumableSession: false,
        resumableSessionSegment: 'ahead',
        hasTodayReady: true,
      })
    ).toBe('continue-ahead');
  });
});
