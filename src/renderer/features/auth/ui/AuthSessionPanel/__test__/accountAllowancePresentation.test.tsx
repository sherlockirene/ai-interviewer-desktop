// 中文：校验账户额度在两种正式展示位置的状态和时间语义。
// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthSessionBalance } from '../ui/AuthSessionBalance';
import { formatAccountDisplay } from '../model/authSessionUiModel';

afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ''; });

describe('账户额度展示', () => {
  it.each([true, false])('在菜单及设置页独立展示额度和完整到期时间 menu=%s', (menu) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-10T00:00:00Z'));
    const el = document.body.appendChild(document.createElement('div'));
    const root = createRoot(el);
    act(() => root.render(<AuthSessionBalance balance={1987} isBusy={false} lastAuthAt={null} menu={menu} onRefresh={() => undefined} trialAllowance={{ issuedAt: '2026-11-09T00:00:00Z', expiresAt: '2026-11-12T13:07:09Z', remainingPoints: 1987, status: 'active' }} />));
    expect(el.querySelector('[data-trial-amount]')?.textContent).toContain('1,987');
    expect(el.querySelector('[data-trial-expiry] time')?.getAttribute('datetime')).toBe('2026-11-12T13:07:09Z');
    act(() => root.unmount());
  });
  it('在到期前 24 小时切换提示，到期状态保留到期时间', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-10T00:00:00Z'));
    const el = document.body.appendChild(document.createElement('div'));
    const root = createRoot(el);
    const allowance = { issuedAt: '2026-11-09T00:00:00Z', expiresAt: '2026-11-11T00:00:02Z', remainingPoints: 100, status: 'active' as const };
    const render = (status: 'active' | 'expired') => <AuthSessionBalance balance={100} isBusy={false} lastAuthAt={null} menu onRefresh={() => undefined} trialAllowance={{ ...allowance, status }} />;
    act(() => root.render(render('active')));
    expect(el.querySelector('[data-status="active"]')).not.toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(2100); });
    expect(el.querySelector('[data-status="soon"]')).not.toBeNull();
    act(() => root.render(render('expired')));
    expect(el.querySelector('[data-status="expired"]')).not.toBeNull();
    expect(el.querySelector('[data-trial-expiry] time')).not.toBeNull();
    act(() => root.unmount());
  });
  it('仅将新格式体验账号显示成短账号，普通邮箱保持原样', () => {
    expect(formatAccountDisplay('a2bc3def@account.invalid')).toBe('A2BC-3DEF');
    expect(formatAccountDisplay('person@example.com')).toBe('person@example.com');
    expect(formatAccountDisplay('legacy@account.invalid')).toBe('legacy@account.invalid');
  });
});
