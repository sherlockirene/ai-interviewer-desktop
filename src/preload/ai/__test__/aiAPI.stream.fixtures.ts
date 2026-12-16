// Test fixtures for AI streaming contract tests.
import { vi } from 'vitest';

import { createAuthSessionStore } from 'preload/auth/session/authSessionStore';

/**
 * Creates a mock fetch function that handles egress authorize/report endpoints.
 * The handler is called for non-egress endpoints.
 */
export const createEgressAwareFetch = (
  handler: (...args: unknown[]) => Promise<Response>
) =>
  vi.fn(async (...args: unknown[]) => {
    const [url] = args;
    if (typeof url === 'string' && url.endsWith('/egress/authorize')) {
      return new Response(
        JSON.stringify({
          egressTicket: 'ticket-stream',
          nonce: 'nonce-stream',
          expiresAt: '2026-02-16T00:00:00.000Z',
          binding: {
            provider: 'openai',
            method: 'POST',
            path: '/v1/chat/completions',
            hash: 'hash-stream',
            providerType: 'LLM',
            providerId: 'openai',
            operation: 'generate_answer',
            requestDigest: 'digest-stream',
          },
          providerAuth: {
            headers: {
              'x-egress-ticket': 'ticket-stream',
              'x-egress-nonce': 'nonce-stream',
            },
          },
        }),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }
      );
    }
    if (typeof url === 'string' && url.endsWith('/egress/report')) {
      return new Response(
        JSON.stringify({ accepted: true }),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }
      );
    }
    return handler(...args);
  });

/**
 * Creates an authenticated auth session store for testing.
 */
export const createAuthenticatedStore = () => {
  const authStore = createAuthSessionStore();
  authStore.setAuthenticated({
    userId: 'u-stream',
    sessionId: 's-stream',
    deviceId: 'dev-stream',
    accessToken: 'not-a-jwt',
    refreshToken: 'refresh-stream',
    lastAuthAt: Date.now(),
  });
  return authStore;
};

/**
 * Flushes microtasks for async test synchronization.
 */
export const flushMicrotasks = async () => {
  await Promise.resolve();
  await Promise.resolve();
  await new Promise(resolve => setTimeout(resolve, 0));
  await new Promise(resolve => setTimeout(resolve, 0));
};

/**
 * Creates a deferred promise for async test synchronization.
 */
export const createDeferred = <T,>() => {
  let resolve!: (value: T | PromiseLike<T>) => void;
  const promise = new Promise<T>(innerResolve => {
    resolve = innerResolve;
  });
  return { promise, resolve };
};
