/** 中文：阿里云只负责合成协议，认证来自同一公共执行上下文。 */
import { describe, expect, it, vi } from 'vitest';

const route = {
  domain: 'tts' as const,
  source: 'byok' as const,
  providerId: 'aliyun',
  serviceId: 'qwen-tts',
  model: 'qwen3-tts-flash',
  voiceId: 'Cherry',
  baseUrl: 'https://dashscope.aliyuncs.com/api/v1',
  selectionKey: 'tts:aliyun:byok',
  fallbackReason: null,
};
const wav = new Uint8Array(44);
wav.set([82, 73, 70, 70]);
wav.set([87, 65, 86, 69], 8);

describe('Aliyun TTS adapter', () => {
  it('按官方规则预估汉字双字符而字母标点单字符', async () => {
    const { createAliyunTtsAdapter } = await import('../aliyunTtsAdapter');
    expect(createAliyunTtsAdapter().estimateCharacters?.({ text: '中A文123。' })).toBe(9);
  });
  it('preserves the native receipt even when character usage is absent', async () => {
    const module = await import('../aliyunTtsAdapter');
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            request_id: 'native-no-usage',
            output: {
              audio: {
                url: 'https://dashscope-result-bj.oss-cn-beijing.aliyuncs.com/fixture.wav',
              },
            },
          })
        )
      )
      .mockResolvedValueOnce(new Response(wav));
    const onUsage = vi.fn();
    const result = await module
      .createAliyunTtsAdapter(fetcher)
      .synthesize(
        { text: '你好' },
        {
          requestKey: 'missing-usage',
          route,
          authentication: {
            source: 'byok',
            credentialFields: { apiKey: 'fixture-key' },
          },
          onUsage,
        }
      );
    expect(result.usage).toBeUndefined();
    expect(onUsage).toHaveBeenCalledWith(undefined, 'native-no-usage');
  });
  it('translates intent, preserves character usage and downloads audio without forwarding credentials', async () => {
    const module = await import('../aliyunTtsAdapter').catch(() => null);
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            request_id: 'native',
            output: {
              audio: {
                url: 'https://dashscope-result-bj.oss-cn-beijing.aliyuncs.com/fixture.wav',
              },
            },
            usage: { characters: 2, input_tokens: 0 },
          }),
          { headers: { 'content-type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(new Response(wav));
    const onUsage = vi.fn();
    const result = await module
      ?.createAliyunTtsAdapter(fetcher)
      .synthesize(
        { text: '你好', language: 'zh' },
        {
          requestKey: 'aliyun-fixture',
          route,
          authentication: {
            source: 'byok',
            credentialFields: { apiKey: 'fixture' },
          },
          onUsage,
        }
      );
    expect(result?.usage).toEqual({ unit: 'char', quantity: 2 });
    expect(onUsage).toHaveBeenCalledWith(2, 'native');
    expect(fetcher.mock.calls[0][0]).toBe(
      'https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation'
    );
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toMatchObject({
      model: 'qwen3-tts-flash',
      input: { text: '你好', voice: 'Cherry', language_type: 'Chinese' },
    });
    expect(fetcher.mock.calls[1][1]).not.toHaveProperty(
      'headers.Authorization'
    );
    expect(result?.value.bytes.byteLength).toBe(44);
  });
  it('lets the provider adapter translate BYOK and Server auth into Aliyun headers', async () => {
    const module = await import('../aliyunTtsAdapter');
    const createFetcher = () =>
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              output: {
                audio: {
                  url: 'https://dashscope-result-bj.oss-cn-beijing.aliyuncs.com/fixture.wav',
                },
              },
            })
          )
        )
        .mockResolvedValueOnce(new Response(wav));
    const byokFetcher = createFetcher();
    await module.createAliyunTtsAdapter(byokFetcher).synthesize(
      { text: '你好' },
      {
        requestKey: 'aliyun-byok-auth',
        route,
        authentication: {
          source: 'byok',
          credentialFields: { apiKey: 'fixture-user-key' },
        },
        onUsage: vi.fn(),
      }
    );
    expect(byokFetcher.mock.calls[0][1].headers).toMatchObject({
      Authorization: 'Bearer fixture-user-key',
    });

    const serverFetcher = createFetcher();
    await module.createAliyunTtsAdapter(serverFetcher).synthesize(
      { text: '你好' },
      {
        requestKey: 'aliyun-server-auth',
        route: { ...route, source: 'server' },
        authentication: {
          source: 'server',
          providerAuth: {
            delivery: 'headers',
            headers: { Authorization: 'Bearer fixture-server-ticket' },
          },
        },
        onUsage: vi.fn(),
      }
    );
    expect(serverFetcher.mock.calls[0][1].headers).toMatchObject({
      Authorization: 'Bearer fixture-server-ticket',
    });
  });

  it('rejects an auth source that does not match the frozen route before network IO', async () => {
    const module = await import('../aliyunTtsAdapter');
    const fetcher = vi.fn();
    await expect(
      module.createAliyunTtsAdapter(fetcher).synthesize(
        { text: '你好' },
        {
          requestKey: 'aliyun-auth-source-mismatch',
          route,
          authentication: {
            source: 'server',
            providerAuth: { delivery: 'none' },
          },
          onUsage: vi.fn(),
        }
      )
    ).rejects.toMatchObject({ reason: 'tts_provider_auth_invalid' });
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('rejects unsupported services, voices, realtime models and overlong input before network IO', async () => {
    const module = await import('../aliyunTtsAdapter').catch(() => null);
    expect(module).not.toBeNull();
    for (const invalid of [
      { ...route, source: 'local' as const },
      { ...route, serviceId: 'unknown' },
      { ...route, model: 'qwen3-tts-flash-realtime' },
      { ...route, voiceId: '' },
    ]) {
      expect(() =>
        module!.createAliyunTtsAdapter().validate({ text: '你好' }, invalid)
      ).toThrow();
    }
    expect(() =>
      module!
        .createAliyunTtsAdapter()
        .validate({ text: '文'.repeat(601) }, route)
    ).toThrow();
  });
});

// 中文：内嵌音频与 URL 音频使用同一合成回执，不额外发起下载。
it('accepts bounded inline WAV with provider character receipt', async () => {
  const {createAliyunTtsAdapter} = await import('../aliyunTtsAdapter');
  const fetcher = vi.fn(async () => new Response(JSON.stringify({request_id:'inline-native',usage:{characters:60},output:{audio:{data:Buffer.from(wav).toString('base64'),url:''}}})));
  const result = await createAliyunTtsAdapter(fetcher).synthesize({text:'你好'}, {requestKey:'inline',route,authentication:{source:'byok',credentialFields:{apiKey:'fixture'}},onUsage:vi.fn()});
  expect(result.value.bytes).toEqual(wav.buffer);
  expect(result.usage).toEqual({unit:'char',quantity:60});
  expect(result.providerRequestId).toBe('inline-native');
  expect(fetcher).toHaveBeenCalledOnce();
});
it.each(['bad base64!', Buffer.from('invalid wav').toString('base64')])('rejects invalid inline audio', async data => {
  const {createAliyunTtsAdapter} = await import('../aliyunTtsAdapter');
  const fetcher = vi.fn(async () => new Response(JSON.stringify({output:{audio:{data}}})));
  await expect(createAliyunTtsAdapter(fetcher).synthesize({text:'你好'}, {requestKey:'bad-inline',route,authentication:{source:'byok',credentialFields:{apiKey:'fixture'}},onUsage:vi.fn()})).rejects.toMatchObject({reason:'tts_audio_invalid'});
});
// 中文：较大音频仍在公共上限内，不因 base64 正则回溯耗尽调用栈。
it('handles multi-megabyte inline audio and rejects oversized input before decoding', async () => {
  const {createAliyunTtsAdapter} = await import('../aliyunTtsAdapter');
  const large = new Uint8Array(3 * 1024 * 1024); large.set(wav);
  const run = (data: string) => createAliyunTtsAdapter(vi.fn(async () => new Response(JSON.stringify({output:{audio:{data}}})))).synthesize({text:'你好'}, {requestKey:'large-inline',route,authentication:{source:'byok',credentialFields:{apiKey:'fixture'}},onUsage:vi.fn()});
  expect((await run(Buffer.from(large).toString('base64'))).value.bytes.byteLength).toBe(large.length);
  await expect(run('A'.repeat(14 * 1024 * 1024))).rejects.toMatchObject({reason:'tts_audio_too_large'});
});

it('独立 Mock 身份复用同一协议实现并拒绝 BYOK 来源', async()=>{
 const {createAliyunTtsAdapter}=await import('../aliyunTtsAdapter');
 const mockRoute={...route,providerId:'aliyun-mock',source:'server' as const,baseUrl:'http://localhost:8788/mock/dashscope/api/v1'};
 const fetcher=vi.fn(async(_url: RequestInfo | URL, _init?: RequestInit)=>new Response(JSON.stringify({output:{audio:{data:Buffer.from(wav).toString('base64')}},request_id:'mock-id',usage:{characters:2}})));
 const adapter=createAliyunTtsAdapter(fetcher,'aliyun-mock');
 adapter.validate({text:'你好'},mockRoute);
 expect(()=>adapter.validate({text:'你好'},{...mockRoute,source:'byok'})).toThrow();
 const result=await adapter.synthesize({text:'你好'},{requestKey:'mock',route:mockRoute,onUsage:vi.fn(),authentication:{source:'server',providerAuth:{delivery:'headers',headers:{Authorization:'Bearer fixture'}}}});
 expect(fetcher.mock.calls[0]?.[0]).toBe('http://localhost:8788/mock/dashscope/api/v1/services/aigc/multimodal-generation/generation');
 expect(result.usage).toEqual({unit:'char',quantity:2});
});
