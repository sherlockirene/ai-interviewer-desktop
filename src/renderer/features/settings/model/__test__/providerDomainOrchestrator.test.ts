import { describe, expect, it } from 'vitest';

import {
  deriveProviderCapabilities,
  mergeDomainProviders,
  resolveDomainSelection,
  resolveProviderOrigin,
} from '../providerDomainOrchestrator';

describe('providerDomainOrchestrator', () => {
  it('merges server and byok providers for all domains', () => {
    const result = mergeDomainProviders({
      current: {
        ai: ['openai'],
        embedding: ['openai'],
        stt: ['macos'],
        tts: [],
        ocr: [],
      },
      serverManaged: {
        ai: ['ollama'],
        embedding: ['ollama'],
        stt: ['tencent-asr'],
        tts: [],
        ocr: [],
      },
      byok: {
        ai: ['openai'],
        embedding: ['openai'],
        stt: ['openai'],
        tts: [],
        ocr: [],
      },
    });

    expect(result.ai).toEqual(['openai', 'ollama']);
    expect(result.embedding).toEqual(['openai', 'ollama']);
    expect(result.stt).toEqual([
      'macos',
      'local-sherpa-onnx',
      'tencent-asr',
      'openai',
    ]);
  });

  it('supports reset snapshot to avoid legacy residue on profile switch', () => {
    const result = mergeDomainProviders({
      current: {
        ai: ['claude'],
        embedding: ['openai'],
        stt: ['macos'],
        tts: [],
        ocr: [],
      },
      serverManaged: {
        ai: ['ollama'],
        embedding: ['ollama'],
        stt: [],
        tts: [],
        ocr: [],
      },
      byok: {
        ai: ['openai'],
        embedding: ['openai'],
        stt: ['tencent-asr'],
        tts: [],
        ocr: [],
      },
      resetToSnapshot: true,
    });

    expect(result.ai).toEqual(['ollama', 'openai']);
    expect(result.embedding).toEqual(['ollama', 'openai']);
    expect(result.stt).toEqual([
      'macos',
      'local-sherpa-onnx',
      'tencent-asr',
    ]);
  });

  it('重建能力快照时保留本地 STT 与 OCR Provider', () => {
    const result = mergeDomainProviders({
      current: {
        ai: [],
        embedding: [],
        stt: ['macos'],
        tts: [],
        ocr: ['local-tesseract'],
      },
      serverManaged: {
        ai: [],
        embedding: [],
        stt: [],
        tts: [],
        ocr: [],
      },
      byok: {
        ai: [],
        embedding: [],
        stt: [],
        tts: [],
        ocr: [],
      },
      resetToSnapshot: true,
    });

    expect(result.stt).toEqual(['macos', 'local-sherpa-onnx']);
    expect(result.ocr).toEqual(['local-tesseract','local-ppocr']);
  });

  it('derives capabilities and origin with source correction', () => {
    const capabilities = deriveProviderCapabilities({
      domain: 'embedding',
      providerId: 'ollama',
      byokProviders: {
        ai: ['ollama'],
        embedding: ['ollama'],
        stt: [],
        tts: [],
        ocr: [],
      },
      serverManagedProviders: {
        ai: ['ollama'],
        embedding: ['ollama'],
        stt: [],
        tts: [],
        ocr: [],
      },
    });
    expect(capabilities).toEqual({ byok: true, server: true });
    expect(
      resolveProviderOrigin({
        capabilities,
        preferredSource: 'server',
      })
    ).toBe('server');
    expect(
      resolveProviderOrigin({
        capabilities,
        preferredSource: 'byok',
      })
    ).toBe('byok');
    expect(
      resolveProviderOrigin({
        capabilities: { byok: false, server: true },
        preferredSource: 'byok',
      })
    ).toBe('server');
  });

  it('resolves domain selection by remembered -> selected -> server -> byok fallback', () => {
    const base = {
      availableProviders: {
        ai: ['openai', 'ollama'],
        embedding: ['ollama'],
        stt: ['macos', 'tencent-asr'],
        tts: [],
        ocr: [],
      },
      byokProviders: {
        ai: ['openai'],
        embedding: [],
        stt: ['macos'],
        tts: [],
        ocr: [],
      },
      serverManagedProviders: {
        ai: ['ollama'],
        embedding: ['ollama'],
        stt: ['tencent-asr'],
        tts: [],
        ocr: [],
      },
    };

    const remembered = resolveDomainSelection({
      ...base,
      domain: 'ai',
      state: {
        selectedProvider: 'openai',
        preferredSource: 'byok',
        rememberedProvider: 'ollama',
        rememberedSource: 'server',
      },
    });
    expect(remembered).toEqual({
      provider: 'ollama',
      source: 'server',
      shouldShowFallbackHint: false,
    });

    const fallbackServer = resolveDomainSelection({
      ...base,
      domain: 'embedding',
      state: {
        selectedProvider: 'openai',
        preferredSource: 'byok',
        rememberedProvider: null,
        rememberedSource: null,
      },
    });
    expect(fallbackServer).toEqual({
      provider: 'ollama',
      source: 'server',
      shouldShowFallbackHint: false,
    });

    const noProvider = resolveDomainSelection({
      domain: 'ocr',
      availableProviders: { ai: [], embedding: [], stt: [], tts: [],
                                                            ocr: [] },
      byokProviders: { ai: [], embedding: [], stt: [], tts: [],
                                                       ocr: [] },
      serverManagedProviders: { ai: [], embedding: [], stt: [], tts: [],
                                                                ocr: [] },
      state: {
        selectedProvider: null,
        preferredSource: null,
        rememberedProvider: null,
        rememberedSource: null,
      },
    });
    expect(noProvider).toEqual({
      provider: null,
      source: null,
      shouldShowFallbackHint: true,
    });
  });
});
