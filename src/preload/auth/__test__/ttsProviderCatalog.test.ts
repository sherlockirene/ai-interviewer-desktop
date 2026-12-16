/** 中文：TTS 目录扩展必须保留服务端模型，并兼容旧服务端。 */
import { describe, expect, it } from 'vitest';
import { parseProviderCatalogResponse } from '../authProviderCatalogParser';

const empty = {
  providers: [],
  serverManagedProviders: [],
  providerConfigs: {},
};
const tts = {
  providers: ['aliyun'],
  serverManagedProviders: ['aliyun'],
  providerConfigs: {
    aliyun: {
      serviceIds: ['qwen-tts'],
      allowedModels: ['qwen3-tts-flash'],
      defaultModel: 'qwen3-tts-flash',
    },
  },
};
const parse = (extra: object) =>
  parseProviderCatalogResponse({
    sttProviders: [],
    aiProviders: [],
    providersByDomain: {
      ai: empty,
      embedding: empty,
      stt: empty,
      ocr: empty,
      ...extra,
    },
  });

describe('TTS auth catalog', () => {
  it('preserves authorized TTS models and services independently', () => {
    expect(parse({ tts })?.providersByDomain?.tts).toEqual(tts);
  });
  it('treats missing or malformed optional TTS as unavailable without losing other domains', () => {
    for (const extra of [{}, { tts: [] }]) {
      expect(parse(extra)?.providersByDomain).toMatchObject({
        ai: empty,
        embedding: empty,
        stt: empty,
        ocr: empty,
        tts: empty,
      });
    }
  });
});
