import { describe, expect, it } from 'vitest';
import { BUILTIN_AI_PROVIDER_MANIFEST_LIST } from 'shared/providers';
import {
  buildTtsServiceCapabilities,
  isAliyunTtsModelSupported,
  supportsTtsModel,
  TTS_SERVICE_CAPABILITIES,
} from '../providerCapabilities';

describe('TTS service capability declarations', () => {
  it('keeps model support metadata available after JSON serialization', () => {
    const serialized = JSON.parse(
      JSON.stringify(TTS_SERVICE_CAPABILITIES)
    ) as Array<Record<string, unknown>>;

    expect(serialized[0]).toHaveProperty('modelIdPattern');
    expect(serialized[0]).not.toHaveProperty('supportsModel');
  });

  it('uses the declared model pattern for settings and adapter validation', () => {
    const aliyun = TTS_SERVICE_CAPABILITIES.find(
      service => service.providerId === 'aliyun'
    )!;

    expect(supportsTtsModel(aliyun, 'qwen3-tts-flash')).toBe(true);
    expect(supportsTtsModel(aliyun, 'qwen-plus')).toBe(false);
    expect(isAliyunTtsModelSupported('qwen3-tts-instruct-flash')).toBe(false);
  });

  it('rejects a TTS-capable Provider Manifest that omits its service declaration', () => {
    const aliyun = BUILTIN_AI_PROVIDER_MANIFEST_LIST.find(
      manifest => manifest.id === 'aliyun'
    )!;

    expect(() =>
      buildTtsServiceCapabilities({
        builtinManifests: [{ ...aliyun, ttsServices: undefined }],
        nonAiManifests: [],
      })
    ).toThrow('tts_manifest_service_mismatch:aliyun');
  });

  it('rejects a BYOK TTS service whose Provider Manifest cannot discover TTS models', () => {
    const aliyun = BUILTIN_AI_PROVIDER_MANIFEST_LIST.find(
      manifest => manifest.id === 'aliyun'
    )!;

    expect(() =>
      buildTtsServiceCapabilities({
        builtinManifests: [
          {
            ...aliyun,
            validationAdapter: {
              ...aliyun.validationAdapter,
              listModels: { supported: false },
            },
          },
        ],
        nonAiManifests: [],
      })
    ).toThrow('tts_byok_model_discovery_missing:aliyun:qwen-tts');
  });
});
