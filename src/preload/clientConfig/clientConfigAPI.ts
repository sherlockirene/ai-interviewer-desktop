// Preload client-config bridge for runtime purchase/support URL hydration.
import type { ClientConfigSnapshot } from 'shared/clientConfig/types';
import { resolveAuthApiBaseUrl } from 'preload/auth/authConfig';

const CLIENT_CONFIG_TIMEOUT_MS = 5_000;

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

const asValidMaxConcurrentRequests = (value: unknown): number | null => {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  const normalized = Math.floor(value);
  if (normalized <= 0) {
    return null;
  }
  return normalized;
};

const parseClientConfig = (payload: unknown): ClientConfigSnapshot | null => {
  if (!payload || typeof payload !== 'object') {
    return null;
  }
  const body = payload as {
    version?: unknown;
    webBaseUrl?: unknown;
    purchaseUrl?: unknown;
    supportUrl?: unknown;
    aiMaxConcurrentRequests?: unknown;
  };
  if (typeof body.version !== 'string' || body.version.trim().length === 0) {
    return null;
  }
  return {
    version: body.version,
    webBaseUrl: asValidHttpUrl(body.webBaseUrl),
    purchaseUrl: asValidHttpUrl(body.purchaseUrl),
    supportUrl: asValidHttpUrl(body.supportUrl),
    aiMaxConcurrentRequests: asValidMaxConcurrentRequests(
      body.aiMaxConcurrentRequests
    ),
  };
};

/**
 * Creates preload API to fetch backend-driven desktop client config.
 */
export const createClientConfigAPI = (input?: {
  baseUrl?: string;
  timeoutMs?: number;
}) => {
  const baseUrl = input?.baseUrl ?? resolveAuthApiBaseUrl();
  const timeoutMs = input?.timeoutMs ?? CLIENT_CONFIG_TIMEOUT_MS;
  return {
    fetch: async (): Promise<ClientConfigSnapshot> => {
      const controller = new AbortController();
      const timer = setTimeout(() => {
        controller.abort();
      }, timeoutMs);
      try {
        const response = await fetch(`${baseUrl}/client/config`, {
          method: 'GET',
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`client_config_http_${response.status}`);
        }
        const contentType = response.headers.get('content-type') ?? '';
        if (!contentType.includes('application/json')) {
          throw new Error('client_config_invalid_content_type');
        }
        const parsed = parseClientConfig(await response.json());
        if (!parsed) {
          throw new Error('client_config_invalid_payload');
        }
        return parsed;
      } finally {
        clearTimeout(timer);
      }
    },
  };
};

export type ClientConfigAPI = ReturnType<typeof createClientConfigAPI>;
