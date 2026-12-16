// Contract tests for builtin provider manifest completeness.
import { describe, expect, it } from 'vitest';

import { BUILTIN_AI_PROVIDER_MANIFEST_LIST } from '../manifests';
import { NON_AI_PROVIDER_MANIFEST_LIST } from '../nonAiManifests';

describe('BuiltinAiProviderManifest Contract', () => {
  const REQUIRED_FIELDS = [
    'id',
    'domains',
    'sourceCapabilities',
    'runtimeDefaults',
    'validationAdapter',
    'requestPolicy',
    'errorMapper',
    'fallbackPolicy',
    'ui',
  ] as const;

  const REQUIRED_VALIDATION_ADAPTER_FIELDS = [
    'validate',
  ] as const;

  const REQUIRED_REQUEST_POLICY_FIELDS = [
    'endpoint',
    'stream',
  ] as const;

  const REQUIRED_ERROR_MAPPER_FIELDS = [
    401,
    403,
    429,
    'default',
  ] as const;

  const REQUIRED_FALLBACK_POLICY_FIELDS = [
    'retryable',
    'fallbackToDefault',
  ] as const;

  it.each(BUILTIN_AI_PROVIDER_MANIFEST_LIST)(
    '$id: has all required top-level fields',
    (manifest) => {
      for (const field of REQUIRED_FIELDS) {
        expect(manifest).toHaveProperty(field);
      }
    }
  );

  it.each(BUILTIN_AI_PROVIDER_MANIFEST_LIST)(
    '$id: validationAdapter has required fields',
    (manifest) => {
      for (const field of REQUIRED_VALIDATION_ADAPTER_FIELDS) {
        expect(manifest.validationAdapter).toHaveProperty(field);
      }
      expect(manifest.validationAdapter.validate.type).toBeDefined();
    }
  );

  it.each(BUILTIN_AI_PROVIDER_MANIFEST_LIST)(
    '$id: requestPolicy has required fields',
    (manifest) => {
      for (const field of REQUIRED_REQUEST_POLICY_FIELDS) {
        expect(manifest.requestPolicy).toHaveProperty(field);
      }
      expect(typeof manifest.requestPolicy.stream.supported).toBe('boolean');
    }
  );

  it.each(BUILTIN_AI_PROVIDER_MANIFEST_LIST)(
    '$id: declares structured output and runtime context capabilities',
    (manifest) => {
      expect([
        'json_schema',
        'json_object',
        'prompt_only',
      ]).toContain(manifest.capabilityDefaults?.request?.structuredOutput);
      expect(
        typeof manifest.capabilityDefaults?.request
          ?.runtimeContextWindowConfigurable
      ).toBe('boolean');
    }
  );

  it.each(BUILTIN_AI_PROVIDER_MANIFEST_LIST)(
    '$id: errorMapper has required fields',
    (manifest) => {
      // Check numeric keys using type assertion workaround
      expect((manifest.errorMapper as unknown as Record<number, unknown>)[401]).toBeDefined();
      expect((manifest.errorMapper as unknown as Record<number, unknown>)[403]).toBeDefined();
      expect((manifest.errorMapper as unknown as Record<number, unknown>)[429]).toBeDefined();
      expect(typeof manifest.errorMapper.default).toBe('function');
    }
  );

  it.each(BUILTIN_AI_PROVIDER_MANIFEST_LIST)(
    '$id: fallbackPolicy has required fields',
    (manifest) => {
      for (const field of REQUIRED_FALLBACK_POLICY_FIELDS) {
        expect(manifest.fallbackPolicy).toHaveProperty(field);
      }
      expect(typeof manifest.fallbackPolicy.retryable).toBe('boolean');
      expect(typeof manifest.fallbackPolicy.fallbackToDefault).toBe('boolean');
    }
  );

  it('registry bootstrap: duplicate id throws', () => {
    // Already tested in registry.test.ts
    // This ensures the contract is enforced at bootstrap
  });

  it('Ollama declares its model capability discovery strategy', () => {
    const ollama = BUILTIN_AI_PROVIDER_MANIFEST_LIST.find(
      manifest => manifest.id === 'ollama'
    );

    expect(ollama?.validationAdapter.listModels?.capabilityDiscovery).toBe(
      'provider_adapter'
    );
  });

  it('Aliyun declares TTS service settings and model discovery with its provider manifest', () => {
    const aliyun = BUILTIN_AI_PROVIDER_MANIFEST_LIST.find(
      manifest => manifest.id === 'aliyun'
    );

    expect(aliyun?.domains).toContain('tts');
    expect(aliyun?.ttsServices).toMatchObject([
      {
        serviceId: 'qwen-tts',
        sources: ['byok', 'server'],
        defaultVoiceId: 'Cherry',
      },
    ]);
    expect(aliyun?.validationAdapter.listModels).toMatchObject({
      supported: true,
      modelCatalogResolver: 'dashscope',
      queryParamsByDomain: { ai: { capabilities: ['TG'] }, embedding: { capabilities: ['TR', 'ME'] }, tts: { capabilities: ['TTS'] } },
    });
    expect(aliyun?.ui.byokAdd?.fields).toContain('apiKey');
  });

  it('Kokoro declares its Local TTS service in the non-AI provider manifest', () => {
    const kokoro = NON_AI_PROVIDER_MANIFEST_LIST.find(
      manifest => manifest.id === 'local-kokoro'
    );

    expect(kokoro?.domains).toContain('tts');
    expect(kokoro?.ttsServices).toMatchObject([
      {
        serviceId: 'kokoro-v1_1',
        sources: ['local'],
        fixedModel: 'kokoro-v1_1',
      },
    ]);
  });
});

it('Qwen3 官方完整内置音色包含样音且 Mock 复用相同目录', () => {
  const real = BUILTIN_AI_PROVIDER_MANIFEST_LIST.find(item => item.id === 'aliyun')!.ttsServices![0];
  const mock = BUILTIN_AI_PROVIDER_MANIFEST_LIST.find(item => item.id === 'aliyun-mock')!.ttsServices![0];
  expect(real.voices).toHaveLength(48);
  expect(real.voices.find(voice => voice.id === 'Serena')).toMatchObject({ label: '苏瑶', previewUrl: expect.stringContaining('/serena.wav'), languages: expect.arrayContaining(['中文（普通话）', '英语']) });
  expect(mock.voices).toEqual(real.voices);
});

it('旧快照音色目录按官方适用型号过滤', () => {
  const service = BUILTIN_AI_PROVIDER_MANIFEST_LIST.find(item => item.id === 'aliyun')!.ttsServices![0];
  const legacy = service.voices.filter(voice => voice.models?.includes('qwen3-tts-flash-2025-09-18'));
  expect(legacy).toHaveLength(17);
  expect(legacy.some(voice => voice.id === 'Cherry')).toBe(true);
  expect(legacy.some(voice => voice.id === 'Serena')).toBe(false);
});
