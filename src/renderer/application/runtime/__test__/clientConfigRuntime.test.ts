// Unit tests for client-config runtime startup hydration and fallback.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const createRuntimeClientConfigFacadeMock = vi.fn();
const loggerInfo = vi.fn();
const loggerWarn = vi.fn();

vi.mock('../factories/runtimeHelpers', () => ({
  createRuntimeClientConfigFacade: () =>
    createRuntimeClientConfigFacadeMock(),
  getWindowLogger: () => ({
    info: loggerInfo,
    warn: loggerWarn,
  }),
}));

const flushMicrotasks = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

describe('clientConfigRuntime', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    const module = await import('../bootstrap/clientConfigRuntime');
    module.resetClientConfigRuntimeForStories();
  });

  it('hydrates remote purchase url on startup', async () => {
    createRuntimeClientConfigFacadeMock.mockReturnValueOnce({
      fetchClientConfig: vi.fn().mockResolvedValue({
        version: 'cfg-v1',
        webBaseUrl: 'http://localhost:3000',
        purchaseUrl: 'http://localhost:3000/buy',
        supportUrl: null,
        aiMaxConcurrentRequests: 7,
      }),
    });
    const module = await import('../bootstrap/clientConfigRuntime');

    const runtime = module.getClientConfigRuntime();
    await flushMicrotasks();

    expect(runtime.snapshot.source).toBe('remote');
    expect(runtime.snapshot.version).toBe('cfg-v1');
    expect(runtime.snapshot.purchaseUrl).toBe('http://localhost:3000/buy');
    expect(runtime.snapshot.aiMaxConcurrentRequests).toBe(7);
    expect(loggerInfo).toHaveBeenCalledWith(
      'client_config.hydrated',
      expect.objectContaining({
        source: 'remote',
        version: 'cfg-v1',
      })
    );
  });

  it('falls back to env purchase url when remote hydrate fails', async () => {
    vi.stubEnv('VITE_WEB_PURCHASE_URL', 'http://localhost:3010/buy');
    createRuntimeClientConfigFacadeMock.mockReturnValueOnce({
      fetchClientConfig: vi
        .fn()
        .mockRejectedValue(new Error('network_error')),
    });
    const module = await import('../bootstrap/clientConfigRuntime');

    const runtime = module.getClientConfigRuntime();
    await flushMicrotasks();

    expect(runtime.snapshot.source).toBe('env');
    expect(runtime.snapshot.purchaseUrl).toBe('http://localhost:3010/buy');
    expect(runtime.snapshot.aiMaxConcurrentRequests).toBeNull();
    expect(loggerWarn).toHaveBeenCalledWith(
      'client_config.hydrate_failed',
      expect.objectContaining({
        source: 'env',
        hasFallback: true,
      })
    );
  });
});
