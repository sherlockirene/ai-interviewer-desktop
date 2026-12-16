import { describe, expect, it } from 'vitest';

import type { BuiltinAiProviderManifest } from '../types';
import {
  BUILTIN_AI_PROVIDER_IDS,
  BUILTIN_AI_PROVIDER_MANIFESTS,
  listProviderIdsByDomain,
  NON_AI_PROVIDER_MANIFEST_LIST,
  resolveNonAiProviderManifest,
  resolveBuiltinAiProviderManifest,
} from '../index';
import {
  createBuiltinAiProviderManifestRegistry,
  listManifestIdsByDomain,
} from '../registry';

const createMinimalManifest = (
  id:
    | 'openai'
    | 'deepseek'
    | 'claude'
    | 'ollama'
    | 'volcengine'
    | 'aliyun'
    | 'openai-mock'
    | 'volcengine-mock'
    | 'claude-mock'
): BuiltinAiProviderManifest => ({
  id,
  domains: ['ai'] as const,
  sourceCapabilities: { byok: true, server: false },
  runtimeDefaults: { baseUrl: 'https://api.example.com', model: 'default' },
  validationAdapter: {
    validate: { type: 'ai' },
    listModels: { supported: false },
  },
  requestPolicy: {
    endpoint: '/chat/completions',
    byokApiKeyRequired: true,
    stream: { supported: true },
  },
  errorMapper: {
    401: 'provider_not_configured',
    403: 'permission_denied',
    429: 'retryable',
    default: () => 'fatal',
  },
  fallbackPolicy: {
    retryable: true,
    fallbackToDefault: false,
  },
  ui: { displayName: 'OpenAI' },
});

describe('builtin provider manifest registry', () => {
  it('declares distinct DashScope API and Server allow-list catalog resolvers', () => {
    expect(
      BUILTIN_AI_PROVIDER_MANIFESTS.aliyun.validationAdapter.listModels
    ).toMatchObject({
      modelCatalogResolver: 'dashscope',
      serverModelCatalogResolver: 'embedding-name',
    });
  });

  it('exposes ordered builtin provider ids from manifest list', () => {
    expect(BUILTIN_AI_PROVIDER_IDS).toEqual([
      'openai',
      'deepseek',
      'claude',
      'ollama',
      'volcengine',
      'aliyun',
      'aliyun-mock',
      'openai-mock',
      'volcengine-mock',
      'claude-mock',
    ]);
  });

  it('marks protocol mock aliases as server-only development manifests', () => {
    for (const providerId of [
      'openai-mock',
      'volcengine-mock',
      'claude-mock',
    ]) {
      expect(resolveBuiltinAiProviderManifest(providerId)).toMatchObject({
        id: providerId,
        sourceCapabilities: { byok: false, server: true },
      });
    }
  });

  it('resolves builtin manifest by provider id', () => {
    expect(resolveBuiltinAiProviderManifest('openai')).toMatchObject({
      id: 'openai',
      ui: {
        displayName: 'OpenAI',
      },
      runtimeDefaults: {
        baseUrl: 'https://api.openai.com/v1',
        model: '',
      },
    });
    expect(BUILTIN_AI_PROVIDER_MANIFESTS.ollama?.domains).toContain('embedding');
  });

  it('uses generated pluggable metadata for Aliyun', () => {
    const manifest = resolveBuiltinAiProviderManifest('aliyun');

    expect(manifest?.runtimeDefaults.defaultModels).toContain('qwen3.7-max');
    expect(manifest?.runtimeDefaults.baseUrl).toBe(
      'https://dashscope.aliyuncs.com/api/v1'
    );
    expect(manifest?.validationAdapter.listModels).toMatchObject({
      endpoint: '/models',
      modelResolver: 'dashscope',
    });
    expect(manifest?.requestPolicy.endpoint).toBe(
      '/services/aigc/text-generation/generation'
    );
    expect(manifest?.requestPolicy.serverBinding).toBeUndefined();
  });

  it('exposes shared non-ai provider manifests for non-ai domains', () => {
    expect(NON_AI_PROVIDER_MANIFEST_LIST).toHaveLength(4);
    expect(resolveNonAiProviderManifest('local-kokoro')).toMatchObject({
      id: 'local-kokoro',
      domains: ['tts'],
      ttsServices: [
        {
          serviceId: 'kokoro-v1_1',
          sources: ['local'],
        },
      ],
    });
    expect(listProviderIdsByDomain('tts')).toContain('local-kokoro');
    expect(resolveNonAiProviderManifest('tencent-asr')).toMatchObject({
      id: 'tencent-asr',
      domains: ['stt'],
      ui: {
        displayName: 'Tencent ASR',
      },
    });
    expect(listProviderIdsByDomain('stt')).toContain('tencent-asr');
    expect(resolveNonAiProviderManifest('local-tesseract')).toMatchObject({
      id: 'local-tesseract',
      domains: ['ocr'],
      ui: {
        displayName: 'Tesseract OCR',
      },
    });
    expect(listProviderIdsByDomain('ocr')).toEqual(['local-tesseract','local-ppocr']);
  });

  it('keeps a pure TTS manifest out of the AI provider domain', () => {
    /** 中文：模拟同时存在 LLM Provider 与纯 TTS Provider 的注册声明。 */
    const manifests = [
      { id: 'openai', domains: ['ai'] },
      { id: 'voice-only', domains: ['tts'] },
    ] as const;

    expect(listManifestIdsByDomain('ai', manifests)).toEqual(['openai']);
    expect(listManifestIdsByDomain('tts', manifests)).toEqual(['voice-only']);
  });

  it('throws when duplicate provider manifest id exists', () => {
    expect(() =>
      createBuiltinAiProviderManifestRegistry([
        createMinimalManifest('openai'),
        createMinimalManifest('openai'),
      ])
    ).toThrowError('duplicate_builtin_provider_manifest:openai');
  });
});
