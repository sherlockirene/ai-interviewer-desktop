// Unit tests for preload-backed client config facade.
import { describe, expect, it, vi } from 'vitest';
import { PreloadClientConfigFacade } from '../preload/PreloadClientConfigFacade';

describe('PreloadClientConfigFacade', () => {
  it('reads client config from preload App bridge', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      version: 'cfg-v1',
      webBaseUrl: 'http://localhost:3000',
      purchaseUrl: 'http://localhost:3000/buy',
      supportUrl: null,
    });
    vi.stubGlobal('window', {
      App: {
        clientConfig: {
          fetch: fetchMock,
        },
      },
    });
    const facade = new PreloadClientConfigFacade();

    const snapshot = await facade.fetchClientConfig();

    expect(snapshot.purchaseUrl).toBe('http://localhost:3000/buy');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('throws when preload bridge is unavailable', async () => {
    vi.stubGlobal('window', {
      App: {},
    });
    const facade = new PreloadClientConfigFacade();

    await expect(facade.fetchClientConfig()).rejects.toThrow(
      'client_config_bridge_unavailable'
    );
  });
});
