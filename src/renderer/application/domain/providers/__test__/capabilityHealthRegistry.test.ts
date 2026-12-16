import { describe, expect, it, vi } from 'vitest';
import { createCapabilityHealthRegistry } from '../capabilityHealthRegistry';

describe('capability health registry', () => {
  it('isolates current health by exact capability binding and expires stale observations', () => {
    const registry = createCapabilityHealthRegistry();
    const listener = vi.fn();
    registry.subscribe(listener);
    registry.record('ai:ollama:a', 'unavailable', 'service_unreachable', 1000);
    expect(registry.get('ai:ollama:a', 2000)).toEqual({ status: 'unavailable', reason: 'service_unreachable', observedAt: 1000 });
    expect(registry.get('embedding:ollama:b', 2000).status).toBe('unknown');
    expect(registry.get('ai:ollama:a', 61001).status).toBe('unknown');
    expect(listener).toHaveBeenCalledTimes(1);
  });
  it('ignores an older response and preserves newer health evidence', () => {
    const registry = createCapabilityHealthRegistry();
    registry.record('ai:ollama:a', 'healthy', null, 2000);
    registry.record('ai:ollama:a', 'unavailable', 'service_unreachable', 1000);
    expect(registry.get('ai:ollama:a', 2000).status).toBe('healthy');
  });
  it('路由可读取失效的最后一次结果，避免停止探测后反复切回故障服务', () => {
    const registry = createCapabilityHealthRegistry();
    registry.record('binding', 'unavailable', 'service_unreachable', 1000);
    expect(registry.get('binding', 61001).status).toBe('unknown');
    expect(registry.getLatest('binding').status).toBe('unavailable');
    registry.record('binding', 'healthy', null, 62000);
    expect(registry.getLatest('binding').status).toBe('healthy');
  });
});
