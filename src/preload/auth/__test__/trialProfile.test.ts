import { describe, expect, it } from 'vitest';
import { parseProfileResponse } from '../authApiParsers';

describe('体验额度资料解析', () => {
  it('保留服务端确认的历史付费状态', () => {
    expect(parseProfileResponse({ userId: 'paid', email: 'p@example.com', planId: 'free', hasEverPaid: true })?.hasEverPaid).toBe(true);
    expect(parseProfileResponse({ userId: 'new', email: 'n@example.com', planId: 'free', hasEverPaid: false })?.hasEverPaid).toBe(false);
  });

  it('旧服务端未返回付费状态时保留未知，不误锁已付费用户', () => {
    expect(parseProfileResponse({ userId: 'legacy', email: 'l@example.com', planId: 'pro' })?.hasEverPaid).toBeUndefined();
  });

  it('保留服务端返回的剩余额度与到期时间', () => {
    const profile = parseProfileResponse({ userId: 'user', email: 'a@example.com', planId: 'free',
      balance: 100, trialAllowance: { issuedAt: '2026-11-09T00:00:00.000Z', expiresAt: '2026-11-11T00:00:00.000Z',
        remainingPoints: 0, status: 'expired' } });
    expect(profile?.trialAllowance).toMatchObject({ remainingPoints: 0, status: 'expired', expiresAt: '2026-11-11T00:00:00.000Z' });
  });
});
