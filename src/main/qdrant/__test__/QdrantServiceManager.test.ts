// Unit tests for Qdrant local service manager behavior.
import { describe, expect, it, vi } from 'vitest';

import { createQdrantServiceManager } from '../QdrantServiceManager';

const createLogger = () => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
});

const createFetchResponse = (ok: boolean): Response =>
  ({ ok } as Response);

const createChildProcess = () => {
  const listeners = new Map<string, ((...args: unknown[]) => void)[]>();
  return {
    on: (event: string, listener: (...args: unknown[]) => void) => {
      const existing = listeners.get(event) ?? [];
      existing.push(listener);
      listeners.set(event, existing);
      return undefined;
    },
    removeAllListeners: () => {
      listeners.clear();
    },
    kill: vi.fn(),
  };
};

describe('createQdrantServiceManager', () => {
  it('skips auto-start when url is remote', async () => {
    const logger = createLogger();
    const fetchMock = vi.fn();
    const spawnMock = vi.fn();

    const manager = createQdrantServiceManager({
      logger,
      config: {
        url: 'https://qdrant.example.com',
        dataDir: '/tmp/qdrant',
        binaryPath: '/tmp/qdrant-bin',
      },
      deps: {
        fetch: fetchMock,
        spawn: spawnMock,
        access: vi.fn(),
        mkdir: vi.fn(),
      },
    });

    await expect(manager.start()).resolves.toBe('disabled');
    expect(spawnMock).not.toHaveBeenCalled();
  });

  it('returns running when health check passes', async () => {
    const logger = createLogger();
    const fetchMock = vi.fn().mockResolvedValue(createFetchResponse(true));
    const spawnMock = vi.fn();

    const manager = createQdrantServiceManager({
      logger,
      config: {
        url: 'http://localhost:6333',
        dataDir: '/tmp/qdrant',
        binaryPath: '/tmp/qdrant-bin',
      },
      deps: {
        fetch: fetchMock,
        spawn: spawnMock,
        access: vi.fn(),
        mkdir: vi.fn(),
      },
    });

    await expect(manager.start()).resolves.toBe('running');
    expect(spawnMock).not.toHaveBeenCalled();
  });

  it('starts a local process when health check fails', async () => {
    vi.useFakeTimers();
    const logger = createLogger();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(createFetchResponse(false))
      .mockResolvedValueOnce(createFetchResponse(true));
    const spawnMock = vi.fn().mockReturnValue(createChildProcess());
    const mkdirMock = vi.fn().mockResolvedValue(undefined);

    const manager = createQdrantServiceManager({
      logger,
      config: {
        url: 'http://localhost:6333',
        dataDir: '/tmp/qdrant',
        binaryPath: '/tmp/qdrant-bin',
        startupTimeoutMs: 50,
        healthCheckIntervalMs: 10,
      },
      deps: {
        fetch: fetchMock,
        spawn: spawnMock,
        access: vi.fn(),
        mkdir: mkdirMock,
        now: () => Date.now(),
        setTimeout: setTimeout,
      },
    });

    const startPromise = manager.start();
    await vi.runAllTimersAsync();

    await expect(startPromise).resolves.toBe('running');
    expect(spawnMock).toHaveBeenCalledTimes(1);
    expect(spawnMock).toHaveBeenCalledWith(
      '/tmp/qdrant-bin',
      [],
      expect.objectContaining({
        cwd: '/tmp/qdrant',
      })
    );
    expect(mkdirMock).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});
