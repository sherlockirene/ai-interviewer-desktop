// Unit tests for preload client config bridge.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createClientConfigAPI } from '../clientConfigAPI';

const fetchMock = vi.fn();

vi.stubGlobal('fetch', fetchMock);

const createJsonResponse = (input: {
  status?: number;
  headers?: Record<string, string>;
  body: unknown;
}) => ({
  ok: (input.status ?? 200) >= 200 && (input.status ?? 200) < 300,
  status: input.status ?? 200,
  headers: {
    get: (key: string) =>
      input.headers?.[key] ??
      input.headers?.[key.toLowerCase()] ??
      null,
  },
  json: async () => input.body,
});

describe('createClientConfigAPI', () => {
  afterEach(() => {
    fetchMock.mockReset();
  });

  it('fetches and normalizes backend client config', async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        headers: { 'content-type': 'application/json' },
        body: {
          version: 'cfg-v1',
          webBaseUrl: 'http://localhost:3000',
          purchaseUrl: 'http://localhost:3000/buy',
          supportUrl: 'https://support.example.com',
          aiMaxConcurrentRequests: 6,
        },
      })
    );
    const api = createClientConfigAPI({
      baseUrl: 'http://localhost:8787',
      timeoutMs: 1_000,
    });

    const snapshot = await api.fetch();

    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:8787/client/config',
      expect.objectContaining({ method: 'GET' })
    );
    expect(snapshot).toEqual({
      version: 'cfg-v1',
      webBaseUrl: 'http://localhost:3000/',
      purchaseUrl: 'http://localhost:3000/buy',
      supportUrl: 'https://support.example.com/',
      aiMaxConcurrentRequests: 6,
    });
  });

  it('rejects invalid payloads', async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        headers: { 'content-type': 'application/json' },
        body: {
          version: '',
          purchaseUrl: 'javascript:alert(1)',
          aiMaxConcurrentRequests: -1,
        },
      })
    );
    const api = createClientConfigAPI({
      baseUrl: 'http://localhost:8787',
      timeoutMs: 1_000,
    });

    await expect(api.fetch()).rejects.toThrow(
      'client_config_invalid_payload'
    );
  });

  it('rejects non-json responses', async () => {
    fetchMock.mockResolvedValueOnce(
      createJsonResponse({
        headers: { 'content-type': 'text/plain' },
        body: 'ok',
      })
    );
    const api = createClientConfigAPI({
      baseUrl: 'http://localhost:8787',
      timeoutMs: 1_000,
    });

    await expect(api.fetch()).rejects.toThrow(
      'client_config_invalid_content_type'
    );
  });
});
