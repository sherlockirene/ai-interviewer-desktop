// Unit tests for TencentAsrSentenceProvider request signing and parsing.
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { SttAudioInput } from 'shared/stt/types';
import { TencentAsrSentenceProvider } from '../TencentAsrSentenceProvider';

const input: SttAudioInput = {
  audio: new Uint8Array([82, 73, 70, 70, 1, 2, 3, 4]),
  format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
  mimeType: 'audio/wav',
  source: 'system',
};

const createProvider = (language = 'zh-CN') =>
  new TencentAsrSentenceProvider({
    credential: {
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
    language,
  });

describe('TencentAsrSentenceProvider', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('sends signed request and returns normalized result', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      expect(body.EngSerViceType).toBe('16k_zh');
      expect(typeof body.Data).toBe('string');
      expect(String(body.Data).length).toBeGreaterThan(0);
      expect(init?.headers).toMatchObject({
        'X-TC-Token': 'tmp-token',
        'X-TC-Action': 'SentenceRecognition',
      });
      const headers = init?.headers as Record<string, string>;
      expect(headers.Authorization).toContain('TC3-HMAC-SHA256');
      return new Response(
        JSON.stringify({
          Response: {
            RequestId: 'req-001',
            Result: 'hello world',
            AudioDuration: 1800,
          },
        }),
        { status: 200 }
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const provider = createProvider();
    const result = await provider.transcribe(input);

    expect(fetchMock).toHaveBeenCalledWith(
      'https://asr.tencentcloudapi.com',
      expect.any(Object)
    );
    expect(result).toMatchObject({
      text: 'hello world',
      providerRequestId: 'req-001',
      usageSeconds: 2,
    });
  });

  it('maps english language to 16k_en service type', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      expect(body.EngSerViceType).toBe('16k_en');
      return new Response(
        JSON.stringify({
          Response: {
            RequestId: 'req-002',
            Result: 'ok',
          },
        }),
        { status: 200 }
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const provider = createProvider('en-US');
    await provider.transcribe(input);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('throws TencentAsrApiError when response contains provider error', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          Response: {
            Error: {
              Code: 'InvalidParameter',
              Message: 'Bad request.',
            },
          },
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const provider = createProvider();
    await expect(provider.transcribe(input)).rejects.toMatchObject({
      name: 'TencentAsrApiError',
      code: 'InvalidParameter',
    });
  });

  it('returns unique mock transcript across calls when credential comes from dev mock issuer', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const provider = new TencentAsrSentenceProvider({
      credential: {
        tmpSecretId: 'TMPID_1234567890abcdef',
        tmpSecretKey: 'TMPKEY_1234567890abcdef1234567890abcd',
        token: 'TMPTOKEN_1234567890abcdef123456',
        expiredAt: '2026-02-16T00:00:00.000Z',
        service: 'asr',
        region: 'ap-guangzhou',
        endpoint: 'asr.tencentcloudapi.com',
        action: 'SentenceRecognition',
        version: '2019-06-14',
      },
    });

    const resultA = await provider.transcribe(input);
    const resultB = await provider.transcribe(input);
    const resultC = await provider.transcribe(input);
    const resultD = await provider.transcribe(input);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(resultA.text).toContain('这是一个mock回答，请回答生命的意义');
    expect(resultB.text).toContain('这是一个mock回答，请描述一次性能优化实践');
    expect(resultC.text).toContain('这是一个mock回答，请解释你如何处理并发冲突');
    expect(resultD.text).toContain('这是一个mock回答，请回答生命的意义');
    expect(new Set([resultA.text, resultB.text, resultC.text, resultD.text]).size).toBe(4);
    expect(resultA.providerRequestId).toBe('mock-tencent-asr-sentence');
  });

  it('keeps rotating mock transcript even when provider instance is recreated', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const config = {
      credential: {
        tmpSecretId: 'TMPID_1234567890abcdef',
        tmpSecretKey: 'TMPKEY_1234567890abcdef1234567890abcd',
        token: 'TMPTOKEN_1234567890abcdef123456',
        expiredAt: '2026-02-16T00:00:00.000Z',
        service: 'asr' as const,
        region: 'ap-guangzhou',
        endpoint: 'asr.tencentcloudapi.com',
        action: 'SentenceRecognition',
        version: '2019-06-14',
      },
    };

    const firstProvider = new TencentAsrSentenceProvider(config);
    const secondProvider = new TencentAsrSentenceProvider(config);
    const thirdProvider = new TencentAsrSentenceProvider(config);

    const resultA = await firstProvider.transcribe(input);
    const resultB = await secondProvider.transcribe(input);
    const resultC = await thirdProvider.transcribe(input);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(
      new Set([resultA.text, resultB.text, resultC.text]).size
    ).toBeGreaterThanOrEqual(2);
  });
});
