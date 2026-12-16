import { describe, expect, it } from 'vitest';
import type { AuthSessionStatus } from 'shared/auth/types';
import type { SoftwareTrialStatus } from 'shared/softwareTrial';
import { resolveSoftwareTrialGateState } from '../softwareTrialAccess';

describe('软件试用访问门禁', () => {
  const expired: SoftwareTrialStatus = { appVersion: '1.2.3', startedAt: 1, expiresAt: 2, remainingMs: 0, isExpired: true };
  const resolve = (overrides: Partial<Parameters<typeof resolveSoftwareTrialGateState>[0]>) => resolveSoftwareTrialGateState({
    trial: expired,
    authReady: true,
    authStatus: 'anonymous' as AuthSessionStatus,
    hasEverPaid: undefined,
    authFailed: false,
    isSettings: false,
    ...overrides,
  });

  it('有效试用正常进入应用', () => {
    expect(resolve({ trial: { ...expired, isExpired: false } })).toBe('allowed');
  });

  it('试用到期的匿名用户看到恢复入口，账户状态明确未付费也受限', () => {
    expect(resolve({})).toBe('expired');
    expect(resolve({ authStatus: 'authenticated', hasEverPaid: false })).toBe('expired');
  });

  it('历史付费或无法确认账户状态时放行，不误锁付费用户', () => {
    expect(resolve({ authStatus: 'authenticated', hasEverPaid: true })).toBe('allowed');
    expect(resolve({ authStatus: 'authenticated', hasEverPaid: undefined })).toBe('allowed');
    expect(resolve({ authFailed: true })).toBe('allowed');
  });

  it('账户设置始终可访问以便登录和恢复', () => {
    expect(resolve({ isSettings: true })).toBe('allowed');
  });

  it('账户与本机试用状态完成核对前显示检查态', () => {
    expect(resolve({ authReady: false })).toBe('checking');
  });
});
