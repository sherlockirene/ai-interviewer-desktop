import { describe, expect, it, vi } from 'vitest';
import { createCapabilityHealthRegistry } from '../capabilityHealthRegistry';
import { createCapabilityHealthMonitor } from '../capabilityHealthMonitor';

describe('capability health monitor', () => {
  it('相同目标检查重叠时保留首次探测结果', async () => {
    const registry = createCapabilityHealthRegistry();
    let finish!: (result: 'ok') => void;
    const monitor = createCapabilityHealthMonitor({ registry, getTargets: () => [{ key: 'overlap', domain: 'ai' as const }], probe: () => new Promise(resolve => { finish = resolve; }), notify: vi.fn(), now: () => 1000 });
    const first = monitor.check();
    await monitor.check();
    finish('ok');
    await first;
    expect(registry.get('overlap', 1000).status).toBe('healthy');
  });
  it('短时间内配置无变化不会重新探测已检查的服务', async () => {
    let now = 1000;
    const probe = vi.fn(async () => 'ok' as const);
    const monitor = createCapabilityHealthMonitor({ registry: createCapabilityHealthRegistry(), getTargets: () => [{ key: 'ai', domain: 'ai' as const }], probe, notify: vi.fn(), now: () => now });
    await monitor.check();
    now += 1000;
    await monitor.check();
    expect(probe).toHaveBeenCalledTimes(1);
    now += 60000;
    await monitor.check();
    expect(probe).toHaveBeenCalledTimes(2);
  });
  it('records each selected capability independently and notifies only on transition to failure', async () => {
    const registry = createCapabilityHealthRegistry();
    const selected = [{ key: 'ai', domain: 'ai' as const }, { key: 'embedding', domain: 'embedding' as const }];
    const notify = vi.fn();
    const monitor = createCapabilityHealthMonitor({ registry, getTargets: () => selected, probe: async () => 'service_unavailable', notify, now: () => 1000 });
    await monitor.check();
    await monitor.check();
    expect(registry.get('ai', 1000).status).toBe('unavailable');
    expect(registry.get('embedding', 1000).status).toBe('unavailable');
    expect(notify).toHaveBeenCalledTimes(2);
  });
  it('ignores stale results after selection changes', async () => {
    const registry = createCapabilityHealthRegistry();
    let selected = [{ key: 'ai:old', domain: 'ai' as const }];
    let finish!: (value: 'service_unavailable') => void;
    const notify = vi.fn();
    const monitor = createCapabilityHealthMonitor({ registry, getTargets: () => selected, probe: () => new Promise(resolve => { finish = resolve; }), notify, now: () => 1000 });
    const pending = monitor.check();
    selected = [{ key: 'ai:new', domain: 'ai' as const }];
    finish('service_unavailable');
    await pending;
    expect(registry.get('ai:old', 1000).status).toBe('unknown');
    expect(notify).not.toHaveBeenCalled();
  });
});
