// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthSessionBalance } from '../ui/AuthSessionBalance';

afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ''; });

describe('体验额度到期刷新', () => {
  it('页面保持打开时在到期时刷新服务端余额', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-09T00:00:00Z'));
    const refresh = vi.fn();
    const root = createRoot(document.body.appendChild(document.createElement('div')));
    act(() => root.render(<AuthSessionBalance balance={100} isBusy={false} lastAuthAt={null} menu={false} onRefresh={refresh}
      trialAllowance={{ issuedAt: '2026-11-08T00:00:00Z', expiresAt: '2026-11-09T00:00:02Z', remainingPoints: 100, status: 'active' }} />));
    await act(async () => { await vi.advanceTimersByTimeAsync(2100); });
    expect(refresh).toHaveBeenCalledTimes(1);
    act(() => root.unmount());
  });
});
