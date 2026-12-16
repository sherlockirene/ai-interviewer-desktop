import { describe, expect, it } from 'vitest';
import {
  classifyOpenAiModelCapability,
  resolveProviderModelCatalogs,
} from '../modelCatalogResolver';

describe('resolveProviderModelCatalogs', () => {
  it('uses Ollama tags capability metadata instead of probing each model', () => {
    const models = [
      { name: 'vector-box', capabilities: ['embedding'] },
      { name: 'embed-capable-chat', capabilities: ['completion'] },
      { name: 'mini-chat', capabilities: ['completion', 'thinking'] },
      {
        name: 'hybrid-model',
        capabilities: ['completion', 'embedding'],
      },
    ];

    expect(
      resolveProviderModelCatalogs({
        resolver: 'ollama',
        payload: { models },
        models: models.map(model => model.name),
      })
    ).toEqual({
      ai: ['embed-capable-chat', 'mini-chat', 'hybrid-model'],
      embedding: ['vector-box', 'hybrid-model'],
    });
  });

  it('classifies OpenAI-compatible model IDs before publishing domain catalogs', () => {
    expect(
      resolveProviderModelCatalogs({
        resolver: 'openai',
        payload: undefined,
        models: [
          'gpt-4.1',
          'text-embedding-3-small',
          'gpt-4o-transcribe',
          'qwen-plus',
        ],
      })
    ).toEqual({
      ai: ['gpt-4.1', 'qwen-plus'],
      embedding: ['text-embedding-3-small'],
    });
  });

  it('classifies OpenAI-compatible text, embedding, speech, and vision model IDs', () => {
    expect(classifyOpenAiModelCapability('gpt-4.1')).toBe('text');
    expect(classifyOpenAiModelCapability('text-embedding-3-small')).toBe(
      'embedding'
    );
    expect(classifyOpenAiModelCapability('gpt-4o-transcribe')).toBe('stt');
    expect(classifyOpenAiModelCapability('gpt-4.1-vision-preview')).toBe('ocr');
  });

  it('classifies DashScope models from declared capabilities, not model names', () => {
    const models = [
      { model: 'text-embedding-lookalike', capabilities: ['TG'] },
      { model: 'vector-model-without-embed-name', capabilities: ['TR'] },
      { model: 'multimodal-vector-model', capabilities: ['ME'] },
      {
        model: 'hybrid-model-without-domain-name',
        capabilities: ['TG', 'TR'],
      },
      { model: 'unknown-model', capabilities: ['Realtime-ASR'] },
    ];

    expect(
      resolveProviderModelCatalogs({
        resolver: 'dashscope',
        payload: { output: { models } },
        models: models.map(model => model.model),
      })
    ).toEqual({
      ai: ['text-embedding-lookalike', 'hybrid-model-without-domain-name'],
      embedding: [
        'vector-model-without-embed-name',
        'multimodal-vector-model',
        'hybrid-model-without-domain-name',
      ],
    });
  });

  it('does not guess a DashScope domain when a model has no declared capability', () => {
    expect(
      resolveProviderModelCatalogs({
        resolver: 'dashscope',
        payload: {
          output: {
            models: [
              { model: 'text-embedding-unknown', capabilities: [] },
              { model: 'qwen-unknown' },
            ],
          },
        },
        models: ['text-embedding-unknown', 'qwen-unknown'],
      })
    ).toEqual({ ai: [], embedding: [] });
  });

  it('keeps name-based Server allow-list classification separate from DashScope API metadata', () => {
    expect(
      resolveProviderModelCatalogs({
        resolver: 'embedding-name',
        payload: null,
        models: ['qwen-plus', 'text-embedding-v4'],
      })
    ).toEqual({ ai: ['qwen-plus'], embedding: ['text-embedding-v4'] });
  });
});

describe('TTS model isolation', () => {
  it('publishes known OpenAI speech models only in the TTS domain', () => {
    expect(classifyOpenAiModelCapability('gpt-4o-mini-tts')).toBe('tts');
    expect(classifyOpenAiModelCapability('tts-1')).toBe('tts');
    expect(classifyOpenAiModelCapability('tts-1-hd')).toBe('tts');
    expect(
      resolveProviderModelCatalogs({
        resolver: 'openai',
        payload: null,
        models: ['gpt-4.1', 'tts-1', 'gpt-4o-mini-tts'],
      })
    ).toEqual({
      ai: ['gpt-4.1'],
      embedding: [],
      tts: ['tts-1', 'gpt-4o-mini-tts'],
    });
  });

  it('uses declared TTS capability and keeps protocol families distinct', () => {
    const models = [
      { model: 'speech-a', capabilities: ['TTS'] },
      { model: 'speech-b', capabilities: ['Realtime-Text-to-Speech'] },
      { model: 'tts-lookalike', capabilities: ['TG'] },
    ];
    expect(
      resolveProviderModelCatalogs({
        resolver: 'dashscope',
        payload: { output: { models } },
        models: models.map(item => item.model),
      })
    ).toEqual({
      ai: ['tts-lookalike'],
      embedding: [],
      tts: ['speech-a', 'speech-b'],
    });
  });
});

/** 中文：响应格式不决定能力域，服务声明才定义可执行语音模型。 */
const speechService = {
  serviceId: 'speech',
  displayName: 'Speech',
  sources: ['byok'] as const,
  modelIdPattern: '^speech-v1$',
  defaultVoiceId: 'neutral',
  voices: [{ id: 'neutral', label: 'Neutral' }],
};
it('将无命名惯例的纯 TTS 模型放入 tts，排除未知模型与 AI 自动切换', () => {
  expect(
    resolveProviderModelCatalogs({
      resolver: 'openai',
      payload: null,
      models: ['speech-v1', 'other'],
      modelDomains: ['tts'],
      ttsServices: [speechService],
    })
  ).toEqual({ ai: [], embedding: [], tts: ['speech-v1'] });
});
it('混合 Provider 保留各域，并从 AI 名称兜底中排除声明的语音模型', () => {
  expect(
    resolveProviderModelCatalogs({
      resolver: 'openai',
      payload: null,
      models: ['gpt-4.1', 'speech-v1', 'text-embedding-v1'],
      modelDomains: ['ai', 'embedding', 'tts'],
      ttsServices: [speechService],
    })
  ).toEqual({
    ai: ['gpt-4.1'],
    embedding: ['text-embedding-v1'],
    tts: ['speech-v1'],
  });
});
it('能力元数据明确声明的双用途模型可同时进入两个域', () => {
  expect(
    resolveProviderModelCatalogs({
      resolver: 'dashscope',
      payload: {
        output: {
          models: [{ model: 'speech-v1', capabilities: ['TG', 'TTS'] }],
        },
      },
      models: ['speech-v1'],
      modelDomains: ['ai', 'tts'],
      ttsServices: [speechService],
    })
  ).toEqual({ ai: ['speech-v1'], embedding: [], tts: ['speech-v1'] });
});

it('removes Ollama fallback AI classification for declared speech while preserving explicit dual use', () => {
  const service = {
    serviceId: 'speech',
    displayName: 'Speech',
    sources: ['byok'] as const,
    modelIdPattern: '^speech-',
    defaultVoiceId: 'neutral',
    voices: [{ id: 'neutral', label: 'Neutral' }],
  };
  expect(
    resolveProviderModelCatalogs({
      resolver: 'ollama',
      payload: {
        models: [
          { name: 'speech-only' },
          { name: 'speech-dual', capabilities: ['completion'] },
        ],
      },
      models: ['speech-only', 'speech-dual'],
      modelDomains: ['ai', 'tts'],
      ttsServices: [service],
    })
  ).toEqual({
    ai: ['speech-dual'],
    embedding: [],
    tts: ['speech-only', 'speech-dual'],
  });
});

it('restricts protocol TTS results to executable declared services', () => {
  const service = {
    serviceId: 'speech',
    displayName: 'Speech',
    sources: ['byok'] as const,
    modelIdPattern: '^speech-v1$',
    defaultVoiceId: 'neutral',
    voices: [{ id: 'neutral', label: 'Neutral' }],
  };
  expect(
    resolveProviderModelCatalogs({
      resolver: 'dashscope',
      payload: {
        output: {
          models: [{ model: 'speech-realtime', capabilities: ['TTS'] }],
        },
      },
      models: ['speech-realtime'],
      modelDomains: ['ai', 'tts'],
      ttsServices: [service],
    })
  ).toEqual({ ai: [], embedding: [] });
});
