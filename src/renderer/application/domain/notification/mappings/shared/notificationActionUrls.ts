// URL helpers for notification recovery actions.

const trimTrailingSlash = (value: string): string =>
  value.endsWith('/') ? value.slice(0, -1) : value;

const asValidHttpUrl = (value: unknown): string | null => {
  if (typeof value !== 'string') {
    return null;
  }
  const normalized = value.trim();
  if (normalized.length === 0) {
    return null;
  }
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
};

/**
 * Resolves purchase page URL from local env fallback configuration.
 */
export const resolveWebPurchaseUrlFromEnv = (): string | null => {
  const explicit = asValidHttpUrl(import.meta.env.VITE_WEB_PURCHASE_URL);
  if (explicit) {
    return explicit;
  }
  const base = asValidHttpUrl(import.meta.env.VITE_WEB_BASE_URL);
  if (base) {
    return `${trimTrailingSlash(base)}/buy`;
  }
  return null;
};

let runtimePurchaseUrl: string | null = null;

/**
 * Updates runtime purchase URL hydrated from backend client config.
 */
export const setRuntimeWebPurchaseUrl = (value: string | null): void => {
  runtimePurchaseUrl = asValidHttpUrl(value);
};

/**
 * Resolves purchase URL in priority order: runtime config > env fallback.
 */
export const resolveWebPurchaseUrl = (): string | null => {
  return runtimePurchaseUrl ?? resolveWebPurchaseUrlFromEnv();
};

/**
 * Resets runtime override for test/story isolation.
 */
export const resetRuntimeWebPurchaseUrlForStories = (): void => {
  runtimePurchaseUrl = null;
};
