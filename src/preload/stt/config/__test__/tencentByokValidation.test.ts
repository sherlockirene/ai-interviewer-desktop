import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { validateTencentByokCredential } from '../tencentByokValidation';

describe('validateTencentByokCredential', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('returns ok when sts call succeeds', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ Response: { RequestId: 'req-1' } }),
    });

    const result = await validateTencentByokCredential({
      secretId: 'AKID123456789012',
      secretKey: 'secret-key-value-1234567890',
    });

    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.headers).toMatchObject({
      'X-TC-Action': 'GetCallerIdentity',
      'X-TC-Region': 'ap-guangzhou',
      'X-TC-Version': '2018-08-13',
    });
    expect(init.body).toBe('{}');
  });

  it('maps SecretIdNotFound to precise reason', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({
        Response: { Error: { Code: 'AuthFailure.SecretIdNotFound' } },
      }),
    });

    const result = await validateTencentByokCredential({
      secretId: 'AKID123456789012',
      secretKey: 'secret-key-value-1234567890',
    });

    expect(result).toEqual({
      ok: false,
      error: {
        code: 'provider_not_configured',
        reason: 'tencent_secret_id_not_found',
      },
    });
  });

  it('maps SignatureExpire to clock skew reason', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({
        Response: { Error: { Code: 'AuthFailure.SignatureExpire' } },
      }),
    });

    const result = await validateTencentByokCredential({
      secretId: 'AKID123456789012',
      secretKey: 'secret-key-value-1234567890',
    });

    expect(result).toEqual({
      ok: false,
      error: {
        code: 'provider_not_configured',
        reason: 'tencent_clock_skew',
      },
    });
  });
});
