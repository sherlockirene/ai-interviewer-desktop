// Renderer facade that bridges client config fetch to preload API.
import type { ClientConfigSnapshot } from 'shared/clientConfig/types';
import type { ClientConfigFacade } from '../domain/ClientConfigFacade';

/**
 * Fetches backend client config through preload (`window.App.clientConfig`).
 */
export class PreloadClientConfigFacade implements ClientConfigFacade {
  public async fetchClientConfig(): Promise<ClientConfigSnapshot> {
    const fetcher = window.App?.clientConfig?.fetch;
    if (!fetcher) {
      throw new Error('client_config_bridge_unavailable');
    }
    return fetcher();
  }
}
