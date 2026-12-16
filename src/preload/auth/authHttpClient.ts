// Shared fetch helper for preload auth API calls with timeout support.
import { preloadLogger } from '../logger';

type HttpMethod = 'GET' | 'POST';

export type AuthHttpRequestOptions = {
  baseUrl: string;
  path: string;
  method: HttpMethod;
  timeoutMs: number;
  body?: unknown;
  accessToken?: string;
  deviceId?: string;
};

export type AuthHttpResponse<TPayload> = {
  ok: boolean;
  status: number;
  payload: TPayload | null;
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/**
 * Executes an auth HTTP request and parses JSON payloads when possible.
 */
export const requestAuthJson = async <TPayload>(
  options: AuthHttpRequestOptions
): Promise<AuthHttpResponse<TPayload>> => {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, options.timeoutMs);

  try {
    const headers: Record<string, string> = {};
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (options.accessToken) {
      headers.Authorization = `Bearer ${options.accessToken}`;
    }
    if (options.deviceId) {
      headers['x-device-id'] = options.deviceId;
    }

    const response = await fetch(`${options.baseUrl}${options.path}`, {
      method: options.method,
      headers,
      body:
        options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    let payload: TPayload | null = null;
    const contentType = response.headers.get('content-type') ?? '';
    const shouldReadJson = contentType.includes('application/json');
    if (shouldReadJson) {
      const parsed = (await response.json()) as unknown;
      payload = isObject(parsed) || Array.isArray(parsed)
        ? (parsed as TPayload)
        : null;
    }

    if (!response.ok) {
      preloadLogger.warn('[auth-http] non-ok response', {
        url: `${options.baseUrl}${options.path}`,
        method: options.method,
        status: response.status,
        payload: isObject(payload) ? JSON.stringify(payload) : String(payload),
      });
    }

    return {
      ok: response.ok,
      status: response.status,
      payload,
    };
  } catch (error) {
    preloadLogger.warn('[auth-http] request failed', {
      url: `${options.baseUrl}${options.path}`,
      method: options.method,
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  } finally {
    clearTimeout(timer);
  }
};
