// Facade contract for startup client config hydration.
import type { ClientConfigSnapshot } from 'shared/clientConfig/types';

export interface ClientConfigFacade {
  fetchClientConfig(): Promise<ClientConfigSnapshot>;
}
