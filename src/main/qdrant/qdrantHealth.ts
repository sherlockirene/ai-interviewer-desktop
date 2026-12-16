// Qdrant health check helpers.

import type { QdrantServiceDeps } from './qdrantTypes';

/**
 * Checks the Qdrant health endpoint.
 */
export const checkQdrantHealth = async (
  url: string,
  fetchImpl: typeof fetch
): Promise<boolean> => {
  try {
    const response = await fetchImpl(new URL('/healthz', url));
    return response.ok;
  } catch {
    return false;
  }
};

/**
 * Polls Qdrant health until ready or timeout.
 */
export const waitForQdrantHealthy = async (
  url: string,
  deps: QdrantServiceDeps,
  timeoutMs: number,
  intervalMs: number
): Promise<boolean> => {
  const start = deps.now();

  while (deps.now() - start < timeoutMs) {
    const healthy = deps.fetch
      ? await checkQdrantHealth(url, deps.fetch)
      : false;
    if (healthy) {
      return true;
    }
    await delay(intervalMs, deps.setTimeout);
  }

  return false;
};

const delay = (ms: number, setTimeoutImpl: typeof setTimeout) =>
  new Promise<void>((resolve) => {
    setTimeoutImpl(resolve, ms);
  });
