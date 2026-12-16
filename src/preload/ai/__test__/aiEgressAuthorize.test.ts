// Unit tests for preload egress authorize helper behavior.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { authorizeEgressCall } from '../egress/aiEgressAuthorize';
import { createAuthSessionStore } from 'preload/auth/session/authSessionStore';

const createAuthenticatedStore = () => {
  const store = createAuthSessionStore();
  store.setAuthenticated({
    userId: 'u-1',
    sessionId: 's-1',
    deviceId: 'dev-1',
    accessToken: 'access-token',
    refreshToken: 'refresh-token',
    lastAuthAt: Date.now(),
  });
  return store;
};

describe('aiEgressAuthorize', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns parsed authorize context on success', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            egressTicket: 'ticket-1',
            nonce: 'nonce-1',
            expiresAt: '2026-02-16T00:00:00.000Z',
            binding: {
              provider: 'openai',
              method: 'POST',
              path: '/v1/chat/completions',
              hash: 'hash-1',
              providerType: 'LLM',
              providerId: 'openai',
              operation: 'generate_answer',
              requestDigest: 'digest-1',
            },
            providerAuth: {
              delivery: 'headers',
              headers: {
                'x-egress-ticket': 'ticket-1',
                'x-egress-nonce': 'nonce-1',
              },
            },
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await authorizeEgressCall({
      baseUrl: 'http://localhost:8787',
      timeoutMs: 1000,
      authStore: createAuthenticatedStore(),
      usageIntentId: 'intent-1',
      providerType: 'LLM',
      providerId: 'openai',
      operation: 'generate_answer',
      requestDigest: 'digest-1',
    });

    expect(result.egressTicket).toBe('ticket-1');
    expect(result.binding.requestDigest).toBe('digest-1');
    expect(result.binding.path).toBe('/v1/chat/completions');
    expect(result.providerAuth.delivery).toBe('headers');
    expect(result.providerAuth.headers?.['x-egress-ticket']).toBe('ticket-1');
    const fetchCalls = fetchMock.mock.calls as unknown as Array<
      [unknown, RequestInit | undefined]
    >;
    const headers = fetchCalls[0]?.[1]?.headers as
      | Record<string, string>
      | undefined;
    expect(headers?.Authorization).toBe('Bearer access-token');
    expect(headers?.['x-device-id']).toBe('dev-1');
  });

  it('supports query delivery for ollama without extra headers', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            egressTicket: 'ticket-q',
            nonce: 'nonce-q',
            expiresAt: '2026-02-16T00:00:00.000Z',
            binding: {
              provider: 'ollama',
              method: 'POST',
              path: '/api/generate',
              endpoint: 'http://server-ollama:11434',
              hash: 'hash-q',
              providerType: 'LLM',
              providerId: 'ollama',
              operation: 'generate_answer',
              requestDigest: 'digest-q',
            },
            providerAuth: {
              delivery: 'query',
              query: {
                'x-egress-ticket': 'ticket-q',
                'x-egress-nonce': 'nonce-q',
              },
            },
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await authorizeEgressCall({
      baseUrl: 'http://localhost:8787',
      timeoutMs: 1000,
      authStore: createAuthenticatedStore(),
      usageIntentId: 'intent-1',
      providerType: 'LLM',
      providerId: 'ollama',
      operation: 'generate_answer',
      requestDigest: 'digest-q',
    });

    expect(result.providerAuth.delivery).toBe('query');
    expect(result.providerAuth.headers).toBeUndefined();
    expect(result.providerAuth.query?.['x-egress-ticket']).toBe('ticket-q');
    expect(result.binding.endpoint).toBe('http://server-ollama:11434');
  });

  it('parses tencent tc3 temporary credential payload for STT', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            egressTicket: 'ticket-t',
            nonce: 'nonce-t',
            expiresAt: '2026-02-16T00:00:00.000Z',
            binding: {
              provider: 'real-tencent-asr',
              method: 'POST',
              path: '/',
              hash: 'hash-t',
              providerType: 'STT',
              providerId: 'real-tencent-asr',
              operation: 'onesentence',
              requestDigest: 'digest-t',
            },
            providerAuth: {
              delivery: 'none',
              authMode: 'tencent_tc3_temp',
              credentials: {
                tencentTemp: {
                  tmpSecretId: 'tmp-id',
                  tmpSecretKey: 'tmp-key',
                  token: 'tmp-token',
                  expiredAt: '2026-02-16T00:00:00.000Z',
                  service: 'asr',
                  region: 'ap-guangzhou',
                  endpoint: 'asr.tencentcloudapi.com',
                  action: 'SentenceRecognition',
                  version: '2019-06-14',
                },
              },
            },
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await authorizeEgressCall({
      baseUrl: 'http://localhost:8787',
      timeoutMs: 1000,
      authStore: createAuthenticatedStore(),
      usageIntentId: 'intent-1',
      providerType: 'STT',
      providerId: 'real-tencent-asr',
      operation: 'onesentence',
      requestDigest: 'digest-t',
    });

    expect(result.providerAuth.delivery).toBe('none');
    expect(result.providerAuth.authMode).toBe('tencent_tc3_temp');
    expect(result.providerAuth.credentials?.tencentTemp).toMatchObject({
      tmpSecretId: 'tmp-id',
      service: 'asr',
      endpoint: 'asr.tencentcloudapi.com',
    });
  });

  it('preserves an opaque provider credential for a future STT adapter', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            egressTicket: 'ticket-future-stt',
            nonce: 'nonce-future-stt',
            expiresAt: '2026-02-16T00:00:00.000Z',
            binding: {
              provider: 'future-stt',
              method: 'POST',
              path: '/v1/stream',
              hash: 'hash-future-stt',
              providerType: 'STT',
              providerId: 'future-stt',
              operation: 'recognize_session',
              requestDigest: 'digest-future-stt',
            },
            providerAuth: {
              delivery: 'query',
              authMode: 'future_ws_v1',
              credentials: {
                futureSession: {
                  token: 'opaque-token',
                  expiresAt: '2026-02-16T00:00:00.000Z',
                },
              },
            },
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await authorizeEgressCall({
      baseUrl: 'http://localhost:8787',
      timeoutMs: 1000,
      authStore: createAuthenticatedStore(),
      usageIntentId: 'intent-future-stt',
      providerType: 'STT',
      providerId: 'future-stt',
      operation: 'recognize_session',
      requestDigest: 'digest-future-stt',
    });

    expect(result.providerAuth.authMode).toBe('future_ws_v1');
    expect(result.providerAuth.credentials).toEqual({
      futureSession: {
        token: 'opaque-token',
        expiresAt: '2026-02-16T00:00:00.000Z',
      },
    });
  });

  it('throws fatal on session_revoked response', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ error: { code: 'session_revoked' } }), {
          status: 423,
          headers: { 'content-type': 'application/json' },
        })
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      authorizeEgressCall({
        baseUrl: 'http://localhost:8787',
        timeoutMs: 1000,
        authStore: createAuthenticatedStore(),
        usageIntentId: 'intent-1',
        providerType: 'LLM',
        providerId: 'openai',
        operation: 'generate_answer',
        requestDigest: 'digest-1',
      })
    ).rejects.toMatchObject({
      code: 'fatal',
      reason: 'session_revoked',
    });
  });

  it('maps aliyun rejected temporary credential issue to provider_not_configured', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            error: {
              code: 'credential_issue_failed',
              details: {
                reason: 'aliyun_dashscope_rejected',
              },
            },
          }),
          {
            status: 454,
            headers: { 'content-type': 'application/json' },
          }
        )
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      authorizeEgressCall({
        baseUrl: 'http://localhost:8787',
        timeoutMs: 1000,
        authStore: createAuthenticatedStore(),
        usageIntentId: 'intent-1',
        providerType: 'LLM',
        providerId: 'aliyun',
        operation: 'generate_answer',
        requestDigest: 'digest-1',
      })
    ).rejects.toMatchObject({
      code: 'provider_not_configured',
      reason: 'aliyun_server_credential_invalid',
    });
  });

  it('throws retryable on malformed payload or network failure', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      authorizeEgressCall({
        baseUrl: 'http://localhost:8787',
        timeoutMs: 1000,
        authStore: createAuthenticatedStore(),
        usageIntentId: 'intent-1',
        providerType: 'LLM',
        providerId: 'openai',
        operation: 'generate_answer',
        requestDigest: 'digest-1',
      })
    ).rejects.toMatchObject({
      code: 'retryable',
      reason: 'egress_authorize_failed',
    });
  });
});
