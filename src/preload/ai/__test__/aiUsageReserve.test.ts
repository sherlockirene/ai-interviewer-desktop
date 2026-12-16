// Unit tests for backend usage reserve preflight behavior.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAuthSessionStore } from 'preload/auth/session/authSessionStore';

import { reserveUsageIntent } from '../usage/aiUsageReserve';

const createAuthenticatedStore = () => {
  const store = createAuthSessionStore();
  store.setAuthenticated({
    userId: 'u-1',
    sessionId: 's-1',
    deviceId: 'dev-1',
    accessToken: 'expired-access-token',
    refreshToken: 'refresh-token',
    lastAuthAt: Date.now(),
  });
  return store;
};

describe('aiUsageReserve', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('delegates expired-token replay to the shared control-plane client', async () => {
    const authStore = createAuthenticatedStore();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { code: 'token_expired' },
          }),
          {
            status: 419,
            headers: { 'content-type': 'application/json' },
          }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            usageIntentId: 'intent-1',
            traceId: 'trace-1',
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        )
      );
    const controlPlaneClient = {
      request: vi.fn(async ({ execute }) => {
        await execute({
          headers: {
            Authorization: 'Bearer expired-access-token',
            'x-device-id': 'dev-1',
          },
          attempt: 1,
        }).catch((error: unknown) => {
          expect(error).toMatchObject({
            code: 'fatal',
            reason: 'token_expired',
          });
        });
        return execute({
          headers: {
            Authorization: 'Bearer fresh-access-token',
            'x-device-id': 'dev-1',
          },
          attempt: 2,
        });
      }),
    };
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      reserveUsageIntent({
        baseUrl: 'http://localhost:8787',
        timeoutMs: 1_000,
        authStore,
        controlPlaneClient,
        providerId: 'openai',
        operation: 'generate_answer',
        model: 'gpt-4o-mini',
        reservedAmount: 512,
      })
    ).resolves.toEqual({
      usageIntentId: 'intent-1',
      traceId: 'trace-1',
    });

    expect(controlPlaneClient.request).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const retryHeaders = fetchMock.mock.calls[1]?.[1]?.headers as
      | Record<string, string>
      | undefined;
    const firstHeaders = fetchMock.mock.calls[0]?.[1]?.headers as
      | Record<string, string>
      | undefined;
    expect(retryHeaders?.Authorization).toBe('Bearer fresh-access-token');
    expect(firstHeaders?.['Idempotency-Key']).toBeTruthy();
    expect(retryHeaders?.['Idempotency-Key']).toBe(
      firstHeaders?.['Idempotency-Key']
    );
  });

  it('uses the shared control-plane client when provided', async () => {
    const authStore = createAuthenticatedStore();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          usageIntentId: 'intent-2',
          traceId: 'trace-2',
        }),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }
      )
    );
    const controlPlaneClient = {
      request: vi.fn(async ({ execute }) =>
        execute({
          headers: {
            Authorization: 'Bearer shared-token',
            'x-device-id': 'dev-1',
          },
          attempt: 1,
        })
      ),
    };
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      reserveUsageIntent({
        baseUrl: 'http://localhost:8787',
        timeoutMs: 1_000,
        authStore,
        controlPlaneClient,
        providerId: 'openai',
        operation: 'generate_answer',
        model: 'gpt-4o-mini',
        reservedAmount: 512,
      })
    ).resolves.toEqual({
      usageIntentId: 'intent-2',
      traceId: 'trace-2',
    });

    expect(controlPlaneClient.request).toHaveBeenCalledTimes(1);
    const headers = fetchMock.mock.calls[0]?.[1]?.headers as
      | Record<string, string>
      | undefined;
    expect(headers?.Authorization).toBe('Bearer shared-token');
    expect(headers?.['x-device-id']).toBe('dev-1');
    expect(headers?.['Idempotency-Key']).toContain('ai-reserve-');
  });
});
