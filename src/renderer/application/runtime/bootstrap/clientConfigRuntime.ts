// Runtime singleton for desktop client-config hydration and fallback state.
import type { ClientConfigFacade } from 'renderer/facade/domain/ClientConfigFacade';
import {
  resolveWebPurchaseUrlFromEnv,
  resetRuntimeWebPurchaseUrlForStories,
  setRuntimeWebPurchaseUrl,
} from 'renderer/application/domain/notification/mappings/shared/notificationActionUrls';
import {
  createRuntimeClientConfigFacade,
  getWindowLogger,
} from '../factories/runtimeHelpers';

type ClientConfigSource = 'remote' | 'env' | 'none';

export type ClientConfigRuntimeSnapshot = {
  source: ClientConfigSource;
  version: string | null;
  purchaseUrl: string | null;
  fetchedAt: number | null;
  aiMaxConcurrentRequests: number | null;
};

type ClientConfigRuntime = {
  facade: ClientConfigFacade;
  snapshot: ClientConfigRuntimeSnapshot;
};

const createFallbackSnapshot = (): ClientConfigRuntimeSnapshot => {
  const fallbackUrl = resolveWebPurchaseUrlFromEnv();
  return {
    source: fallbackUrl ? 'env' : 'none',
    version: null,
    purchaseUrl: fallbackUrl,
    fetchedAt: null,
    aiMaxConcurrentRequests: null,
  };
};

let runtimeInstance: ClientConfigRuntime | null = null;
let hydrateInFlight: Promise<void> | null = null;

const setSnapshot = (
  runtime: ClientConfigRuntime,
  snapshot: ClientConfigRuntimeSnapshot
): void => {
  runtime.snapshot = snapshot;
  setRuntimeWebPurchaseUrl(snapshot.purchaseUrl);
};

const hydrateClientConfig = async (
  runtime: ClientConfigRuntime
): Promise<void> => {
  const logger = getWindowLogger();
  try {
    const remote = await runtime.facade.fetchClientConfig();
    if (!remote.purchaseUrl) {
      throw new Error('client_config_missing_purchase_url');
    }
    setSnapshot(runtime, {
      source: 'remote',
      version: remote.version,
      purchaseUrl: remote.purchaseUrl,
      fetchedAt: Date.now(),
      aiMaxConcurrentRequests: remote.aiMaxConcurrentRequests,
    });
    logger?.info('client_config.hydrated', {
      source: 'remote',
      version: remote.version,
    });
  } catch (error) {
    const fallback = createFallbackSnapshot();
    setSnapshot(runtime, {
      ...fallback,
      fetchedAt: Date.now(),
    });
    logger?.warn('client_config.hydrate_failed', {
      source: fallback.source,
      hasFallback: fallback.purchaseUrl !== null,
      error:
        error instanceof Error
          ? error.message
          : 'client_config_unknown_error',
    });
  }
};

const ensureHydrate = (runtime: ClientConfigRuntime): void => {
  if (hydrateInFlight) {
    return;
  }
  hydrateInFlight = hydrateClientConfig(runtime).finally(() => {
    hydrateInFlight = null;
  });
};

/**
 * Returns singleton client-config runtime and kicks initial hydrate.
 */
export const getClientConfigRuntime = (): ClientConfigRuntime => {
  if (!runtimeInstance) {
    const fallback = createFallbackSnapshot();
    runtimeInstance = {
      facade: createRuntimeClientConfigFacade(),
      snapshot: fallback,
    };
    setRuntimeWebPurchaseUrl(fallback.purchaseUrl);
  }
  ensureHydrate(runtimeInstance);
  return runtimeInstance;
};

/**
 * Reads current client config snapshot for recovery action handling.
 */
export const getClientConfigSnapshot = (): ClientConfigRuntimeSnapshot => {
  return getClientConfigRuntime().snapshot;
};

/**
 * Resets client-config runtime cache for story/test isolation.
 */
export const resetClientConfigRuntimeForStories = (): void => {
  runtimeInstance = null;
  hydrateInFlight = null;
  resetRuntimeWebPurchaseUrlForStories();
};

/**
 * Testing hook to inject remote config fetch result into runtime.
 */
export const __testables = {
  createFallbackSnapshot,
  hydrateClientConfig,
  setSnapshot,
};
