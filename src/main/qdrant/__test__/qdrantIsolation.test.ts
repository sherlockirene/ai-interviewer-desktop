// 测试渠道不能复用未知端口上的 Qdrant，也不能继承正式存储配置。
import { describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import type { spawn as spawnType } from 'node:child_process';
import { buildQdrantEnv } from '../qdrantProcess';
import { createQdrantServiceManager } from '../QdrantServiceManager';

describe('isolated Qdrant', () => {
  it('waits for its owned process to exit when stopping', async () => {
    const child = Object.assign(new EventEmitter(), { pid: 123, exitCode: null, signalCode: null,
      stderr: null, kill: vi.fn(() => { queueMicrotask(() => child.emit('exit', 0)); return true; }) });
    const manager = createQdrantServiceManager({
      logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      config: { url: 'http://127.0.0.1:16333', dataDir: '/test/data', binaryPath: '/qdrant.exe', exclusive: true },
      deps: { access: vi.fn(), mkdir: vi.fn(), assertPortsAvailable: async () => {},
        fetch: vi.fn().mockResolvedValue({ ok: true }), spawn: vi.fn(() => child) as unknown as typeof spawnType },
    });
    expect(await manager.start()).toBe('running');
    await manager.stop();
    expect(child.kill).toHaveBeenCalledTimes(1);
    expect(manager.getStatus()).toBe('idle');
  });
  it('overrides inherited storage, host and every service port', () => {
    vi.stubEnv('QDRANT__STORAGE__STORAGE_PATH', '/formal/data');
    vi.stubEnv('QDRANT__SERVICE__HTTP_PORT', '6333');
    try {
      const env = buildQdrantEnv({ url: 'http://127.0.0.1:16333', dataDir: '/test/data', binaryPath: null,
        startupTimeoutMs: 1000, healthCheckIntervalMs: 10, exclusive: true, grpcPort: 16334 });
      expect(env.QDRANT__STORAGE__STORAGE_PATH).toBe('/test/data');
      expect(env.QDRANT__SERVICE__HTTP_PORT).toBe('16333');
      expect(env.QDRANT__SERVICE__GRPC_PORT).toBe('16334');
      expect(env.QDRANT__SERVICE__HOST).toBe('127.0.0.1');
      expect(env.QDRANT__CLUSTER__ENABLED).toBe('false');
    } finally { vi.unstubAllEnvs(); }
  });

  it('fails on occupied ports instead of adopting a healthy unknown server', async () => {
    const fetch = vi.fn().mockResolvedValue({ ok: true });
    const spawn = vi.fn();
    const assertPortsAvailable = vi.fn(async () => { throw new Error('port_occupied'); });
    const manager = createQdrantServiceManager({
      logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      config: { url: 'http://127.0.0.1:16333', dataDir: '/test/data', binaryPath: '/qdrant.exe', exclusive: true, grpcPort: 16334 },
      deps: { fetch, spawn, access: vi.fn(), mkdir: vi.fn(),
        assertPortsAvailable },
    });
    expect(await manager.start()).toBe('failed');
    expect(assertPortsAvailable).toHaveBeenCalledWith([16333, 16334]);
    expect(fetch).not.toHaveBeenCalled();
    expect(spawn).not.toHaveBeenCalled();
  });
});
