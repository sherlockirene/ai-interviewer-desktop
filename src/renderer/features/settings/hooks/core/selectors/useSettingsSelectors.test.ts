import { describe, expect, it } from 'vitest';

import { resolveCoreRuntimeState } from './useSettingsSelectors';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';

describe('resolveCoreRuntimeState', () => {
  it('设置展示保留两个失效模型域的选中身份，不将不可执行解释为未选择', () => {
    const ai = createCapabilityBinding({ domain: 'ai', providerId: 'ollama', serviceId: 'llm', source: 'byok', secretsProfileId: 'default', credentialId: 'key', modelId: 'chat', validation: 'invalid', validationReason: 'service_unreachable' });
    const embedding = createCapabilityBinding({ ...ai, domain: 'embedding', serviceId: 'embedding', modelId: 'vector' });
    const state = resolveCoreRuntimeState({ providerConfigs: {}, selectedModelByDomain: { ai: {}, embedding: {} }, capabilityBindingsById: { [ai.bindingId]: ai, [embedding.bindingId]: embedding }, capabilitySelectionByDomain: { ai: { domain: 'ai', bindingId: ai.bindingId }, embedding: { domain: 'embedding', bindingId: embedding.bindingId } } });
    expect(state.activeAiProvider).toBe('ollama');
    expect(state.activeEmbeddingProvider).toBe('ollama');
    expect(state.activeAiModel).toBe('chat');
  });
  it('正式 AI Binding 已选中但没有模型时不显示旧 Provider 模型', () => {
    const result = resolveCoreRuntimeState({
      providerConfigs: {
        openai: { model: 'provider-config-model' },
      },
      /** 中文：旧 Provider 模型镜像故意残留，不应冒充正式选择。 */
      selectedModelByDomain: {
        ai: { openai: 'stale-selected-model' },
        embedding: {},
      },
      capabilityBindingsById: {
        'formal-openai-binding': {
          bindingId: 'formal-openai-binding',
          domain: 'ai',
          providerId: 'openai',
          serviceId: 'llm',
          source: 'byok',
          secretsProfileId: 'profile-A',
          credentialId: 'key-A',
          validation: 'valid',
        },
      },
      capabilitySelectionByDomain: {
        ai: { domain: 'ai', bindingId: 'formal-openai-binding' },
      },
    });

    expect(result.activeAiProvider).toBe('openai');
    expect(result.currentOpenAiModel).toBe('');
    expect(result).not.toHaveProperty('currentOllamaApiKey');
  });

  it('暴露正式 AI Binding 的活动模型而不读取 Provider 配置镜像', () => {
    const result = resolveCoreRuntimeState({
      providerConfigs: {
        aliyun: { model: 'stale-provider-model' },
      },
      selectedModelByDomain: {
        ai: { aliyun: 'stale-selected-model' },
        embedding: {},
      },
      capabilityBindingsById: {
        'formal-aliyun-binding': {
          bindingId: 'formal-aliyun-binding',
          domain: 'ai',
          providerId: 'aliyun',
          serviceId: 'llm',
          source: 'server',
          modelId: 'qwen-max',
          validation: 'valid',
        },
      },
      capabilitySelectionByDomain: {
        ai: {
          domain: 'ai',
          bindingId: 'formal-aliyun-binding',
          /** 中文：空模型镜像不应掩盖正式 Binding 中已冻结的模型。 */
          modelId: '',
        },
      },
    });

    expect(result.activeAiModel).toBe('qwen-max');
  });

  it('derives active providers and runtime model/baseUrl values from settings', () => {
    const result = resolveCoreRuntimeState({
      providerConfigs: {
        openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
        ollama: {
          baseUrl: 'http://localhost:11434',
          model: 'llama3',
        },
        claude: { model: 'claude-3-5-sonnet' },
      },
      selectedModelByDomain: {
        ai: {
          openai: 'gpt-4.1-mini',
          ollama: 'llama3.1',
        },
        embedding: {},
      },
      capabilityBindingsById: {
        'ai:openai:llm:byok:default:gpt-4.1-mini': {
          bindingId: 'ai:openai:llm:byok:default:gpt-4.1-mini',
          domain: 'ai',
          providerId: 'openai',
          serviceId: 'llm',
          source: 'byok',
          secretsProfileId: 'default',
          /** 中文：正式 AI Binding 必须带有具体冻结的凭据 ID。 */
          credentialId: 'openai-key',
          modelId: 'gpt-4.1-mini',
          validation: 'valid',
        },
        'embedding:ollama:embedding:byok:default': {
          bindingId: 'embedding:ollama:embedding:byok:default',
          domain: 'embedding',
          providerId: 'ollama',
          serviceId: 'embedding',
          source: 'byok',
          secretsProfileId: 'default',
          /** 中文：正式 Embedding Binding 必须带有具体冻结的凭据 ID。 */
          credentialId: 'ollama-key',
          modelId: 'nomic-embed-text',
          validation: 'valid',
        },
      },
      capabilitySelectionByDomain: {
        ai: {
          domain: 'ai',
          bindingId: 'ai:openai:llm:byok:default:gpt-4.1-mini',
          modelId: 'gpt-4.1-mini',
        },
        embedding: {
          domain: 'embedding',
          bindingId: 'embedding:ollama:embedding:byok:default',
          modelId: 'nomic-embed-text',
        },
      },
    });

    expect(result.currentOpenAiBaseUrl).toBe('https://api.openai.com/v1');
    expect(result.currentOpenAiModel).toBe('gpt-4.1-mini');
    expect(result.currentOllamaModel).toBe('llama3.1');
    expect(result.activeAiProvider).toBe('openai');
    expect(result.activeEmbeddingProvider).toBe('ollama');
    expect(result.activeSttProvider).toBe(null);
    expect(result.activeSttSource).toBe(null);
  });

  it('derives the active STT provider from the complete capability selection', () => {
    const result = resolveCoreRuntimeState({
      providerConfigs: {},
      selectedModelByDomain: { ai: {}, embedding: {} },
      // 中文：正式选择必须通过 Binding 唯一确定 STT Provider。
      capabilityBindingsById: {
        'stt:tencent-asr:tencent-realtime:byok:profile-a:tencent-key': {
          bindingId: 'stt:tencent-asr:tencent-realtime:byok:profile-a:tencent-key',
          domain: 'stt',
          providerId: 'tencent-asr',
          serviceId: 'tencent-realtime',
          source: 'byok',
          secretsProfileId: 'profile-a',
          credentialId: 'tencent-key',
          validation: 'valid',
        },
      },
      capabilitySelectionByDomain: {
        stt: {
          domain: 'stt',
          bindingId: 'stt:tencent-asr:tencent-realtime:byok:profile-a:tencent-key',
        },
      },
    });

    expect(result.activeSttProvider).toBe('tencent-asr');
    expect(result.activeSttSource).toBe('byok');
  });

  it('derives the active OCR provider from the formal capability selection', () => {
    /** 中文：内置 OCR 卡片的活动态必须由默认正式 Binding 得出。 */
    const binding = {
      bindingId: 'ocr:local-tesseract:ocr:local',
      domain: 'ocr' as const,
      providerId: 'local-tesseract',
      serviceId: 'ocr',
      source: 'local' as const,
      validation: 'valid' as const,
    };
    const result = resolveCoreRuntimeState({
      providerConfigs: {},
      selectedModelByDomain: { ai: {}, embedding: {} },
      capabilityBindingsById: { [binding.bindingId]: binding },
      capabilitySelectionByDomain: {
        ocr: { domain: 'ocr', bindingId: binding.bindingId },
      },
    });

    expect(result.activeOcrProvider).toBe('local-tesseract');
  });
});
