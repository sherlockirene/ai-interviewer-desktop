// Unit tests for the UI-only settings store.
import { beforeEach, describe, expect, it } from 'vitest';

import { DEFAULT_SYSTEM_PROMPT } from 'shared/ai/systemPrompt';
import { resolveModelCapabilitiesForSource } from 'shared/ai/modelCapabilities';
import {
  createCapabilityBinding,
  resolveCapabilitySelectionBinding,
} from 'shared/capabilities/capabilitySelection';
import {
  createCapabilityCredentialKey,
  getCapabilityModelCatalog,
} from 'shared/capabilities/modelCatalog';
import type { KnowledgeBaseConfig } from 'lib/memory/knowledgeBase';
import { INTERVIEW_KNOWLEDGE_BASE_ID } from 'lib/memory/knowledgeBase';
import { DEFAULT_SETTINGS } from '../settingsStoreDefaults';
import { useSettingsStore } from '../useSettingsStore';

const DEFAULT_KNOWLEDGE_BASE: KnowledgeBaseConfig = {
  id: INTERVIEW_KNOWLEDGE_BASE_ID,
  name: 'Interview Knowledge Base',
  description: 'Interview session summaries and key points.',
  source: 'interview',
  searchEnabled: true,
  createdAt: 0,
  updatedAt: 0,
};

describe('useSettingsStore', () => {
  it('uses persistence version 28 to remove the implicit OCR default selection', () => {
    expect(useSettingsStore.persist.getOptions().version).toBe(28);
  });

  beforeEach(() => {
    useSettingsStore.persist.clearStorage();
    useSettingsStore.setState({
      language: 'auto',
      overlayOpacity: 85,
      alwaysOnTop: false,
      hotkeyHint: 'Shift + Cmd + O',
      selectedAudioDeviceId: 'system',
      localAudioCaptureEnabled: false,
      localAudioDeviceId: null,
      sttAutoCommitSilenceMs: 900,
      sttAutoCommitMinChars: 6,
      sttSentenceWindowSec: 60,
      sttSentenceTrimLeadingSilence: true,
      sttSentenceMinSpeechMs: 300,
      sttVadEngine: 'energy',
      sttVadCompactEnabled: true,
      sttTuningConfig: {
        energyGateEnabled: true,
        windowingEnabled: true,
        sileroRefineEnabled: true,
        captureWindowSec: 60,
        rightEdgeProtectionSec: 1.2,
        preRollMs: 200,
        hangoverMs: 240,
        mergeGapMs: 220,
        minSpeechMs: 300,
        eventDrivenEnabled: true,
        adaptiveGateEnabled: true,
        sendRefineWaitMs: 450,
        fallbackIntervalSec: 4,
        refineSliceSec: 5,
        minUnrefinedSec: 1.5,
        maxQueuePending: 24,
        degradeFailThreshold: 3,
        recoverProbeSec: 30,
        patchHighlightMs: 900,
        showRefineDiagnostics: false,
      },
      sttTuningPresetSelection: 'balanced',
      sttTuningCustomSnapshot: {
        energyGateEnabled: true,
        windowingEnabled: true,
        sileroRefineEnabled: true,
        captureWindowSec: 60,
        rightEdgeProtectionSec: 1.2,
        preRollMs: 200,
        hangoverMs: 240,
        mergeGapMs: 220,
        minSpeechMs: 300,
        eventDrivenEnabled: true,
        adaptiveGateEnabled: true,
        sendRefineWaitMs: 450,
        fallbackIntervalSec: 4,
        refineSliceSec: 5,
        minUnrefinedSec: 1.5,
        maxQueuePending: 24,
        degradeFailThreshold: 3,
        recoverProbeSec: 30,
        patchHighlightMs: 900,
        showRefineDiagnostics: false,
      },
      sttTuningProfileSnapshots: {
        balanced: {
          energyGateEnabled: true,
          windowingEnabled: true,
          sileroRefineEnabled: true,
          captureWindowSec: 60,
          rightEdgeProtectionSec: 1.2,
          preRollMs: 200,
          hangoverMs: 240,
          mergeGapMs: 220,
          minSpeechMs: 300,
          eventDrivenEnabled: true,
          adaptiveGateEnabled: true,
          sendRefineWaitMs: 450,
          fallbackIntervalSec: 4,
          refineSliceSec: 5,
          minUnrefinedSec: 1.5,
          maxQueuePending: 24,
          degradeFailThreshold: 3,
          recoverProbeSec: 30,
          patchHighlightMs: 900,
          showRefineDiagnostics: false,
        },
        'noisy-room': {
          energyGateEnabled: true,
          windowingEnabled: true,
          sileroRefineEnabled: true,
          captureWindowSec: 60,
          rightEdgeProtectionSec: 1.6,
          preRollMs: 320,
          hangoverMs: 420,
          mergeGapMs: 320,
          minSpeechMs: 420,
          eventDrivenEnabled: true,
          adaptiveGateEnabled: true,
          sendRefineWaitMs: 650,
          fallbackIntervalSec: 3,
          refineSliceSec: 4,
          minUnrefinedSec: 1.8,
          maxQueuePending: 20,
          degradeFailThreshold: 3,
          recoverProbeSec: 30,
          patchHighlightMs: 900,
          showRefineDiagnostics: false,
        },
        'soft-voice': {
          energyGateEnabled: true,
          windowingEnabled: true,
          sileroRefineEnabled: true,
          captureWindowSec: 60,
          rightEdgeProtectionSec: 1.4,
          preRollMs: 300,
          hangoverMs: 360,
          mergeGapMs: 280,
          minSpeechMs: 160,
          eventDrivenEnabled: true,
          adaptiveGateEnabled: true,
          sendRefineWaitMs: 600,
          fallbackIntervalSec: 5,
          refineSliceSec: 6,
          minUnrefinedSec: 1.5,
          maxQueuePending: 24,
          degradeFailThreshold: 3,
          recoverProbeSec: 30,
          patchHighlightMs: 900,
          showRefineDiagnostics: false,
        },
        'low-latency': {
          energyGateEnabled: true,
          windowingEnabled: true,
          sileroRefineEnabled: false,
          captureWindowSec: 24,
          rightEdgeProtectionSec: 0.8,
          preRollMs: 120,
          hangoverMs: 140,
          mergeGapMs: 100,
          minSpeechMs: 300,
          eventDrivenEnabled: false,
          adaptiveGateEnabled: true,
          sendRefineWaitMs: 80,
          fallbackIntervalSec: 2,
          refineSliceSec: 3,
          minUnrefinedSec: 1.5,
          maxQueuePending: 12,
          degradeFailThreshold: 3,
          recoverProbeSec: 20,
          patchHighlightMs: 900,
          showRefineDiagnostics: false,
        },
        custom: {
          energyGateEnabled: true,
          windowingEnabled: true,
          sileroRefineEnabled: true,
          captureWindowSec: 60,
          rightEdgeProtectionSec: 1.2,
          preRollMs: 200,
          hangoverMs: 240,
          mergeGapMs: 220,
          minSpeechMs: 300,
          eventDrivenEnabled: true,
          adaptiveGateEnabled: true,
          sendRefineWaitMs: 450,
          fallbackIntervalSec: 4,
          refineSliceSec: 5,
          minUnrefinedSec: 1.5,
          maxQueuePending: 24,
          degradeFailThreshold: 3,
          recoverProbeSec: 30,
          patchHighlightMs: 900,
          showRefineDiagnostics: false,
        },
      },
      questionFormatStrategy: 'basic',
      domainLastAuthenticatedSelectionByUser: {},
      byokActiveProfileId: 'default',
      providerSourceByDomain: {
        ai: {
          openai: 'byok',
          claude: 'byok',
          aliyun: 'byok',
          ollama: 'byok',
        },
        embedding: {
          openai: 'byok',
          ollama: 'byok',
        },
        stt: {
          macos: 'local',
          openai: 'byok',
          'tencent-asr': 'server',
        },
        tts: {},
        ocr: {},
      },
      aiAvailableProviders: [],
      aiServerManagedProviders: [],
      aiServerDualChannelPricingProviders: [],
      aiServerReserveEstimates: {},
      aiServerReservePolicies: {},
      availableProvidersByDomain: {
        ai: [],
        embedding: [],
        stt: [],
        tts: [],
        ocr: [],
      },
      serverManagedProvidersByDomain: {
        ai: [],
        embedding: [],
        stt: [],
        tts: [],
        ocr: [],
      },
      aiLastValidatedAt: {
        openai: null,
        claude: null,
        aliyun: null,
        ollama: null,
      },
      lastValidatedAtByDomain: {
        ai: {
          openai: null,
          claude: null,
          aliyun: null,
          ollama: null,
        },
        embedding: {
          openai: null,
          ollama: null,
        },
        stt: {
          macos: null,
          openai: null,
          'tencent-asr': null,
        },
        tts: {},
        ocr: {},
      },
      /** 中文：每个用例从正式能力路由默认值开始，避免跨测试残留。 */
      capabilityBindingsById: DEFAULT_SETTINGS.capabilityBindingsById,
      /** 中文：每个用例从唯一真相源的默认选择开始，不继承前一测试的路由。 */
      capabilitySelectionByDomain: DEFAULT_SETTINGS.capabilitySelectionByDomain,
      capabilitySelectionByTask: {},
      selectedModelByDomain: {
        ai: {
          openai: '',
          claude: 'claude-3-5-sonnet-20240620',
          aliyun: 'claude-3-5-sonnet-20240620',
          ollama: 'llama3',
        },
        embedding: {
          openai: '',
          ollama: '',
        },
        stt: {},
        tts: {},
        ocr: {},
      },
      providerConfigs: {
        openai: {
          baseUrl: 'https://api.openai.com/v1',
          model: '',
        },
        ollama: {
          baseUrl: 'http://localhost:11434',
          model: 'llama3',
        },
      },
      ollamaServerBaseUrl: '',
      tencentAsrSecretId: '',
      tencentAsrSecretKey: '',
      sttLastValidatedAt: {
        macos: null,
        openai: null,
        'tencent-asr': null,
      },
      aiRequestTimeoutMs: 60_000,
      rememberAuthSession: true,
      shortTermMemoryEnabled: false,
      longTermMemoryEnabled: false,
      shortTermMemoryCount: 3,
      longTermMemoryTopK: 3,
      systemPrompt: DEFAULT_SYSTEM_PROMPT,
      knowledgeBases: [DEFAULT_KNOWLEDGE_BASE],
    });
  });

  it('initializes with UI-only defaults', () => {
    const state = useSettingsStore.getState();
    expect(state).toMatchObject({
      language: 'auto',
      overlayOpacity: 85,
      alwaysOnTop: false,
      hotkeyHint: 'Shift + Cmd + O',
      selectedAudioDeviceId: 'system',
      domainLastAuthenticatedSelectionByUser: {},
      providerSourceByDomain: {
        ai: {
          openai: 'byok',
          claude: 'byok',
          aliyun: 'byok',
          ollama: 'byok',
        },
      },
      selectedModelByDomain: {
        ai: {
          openai: '',
          claude: 'claude-3-5-sonnet-20240620',
          aliyun: 'claude-3-5-sonnet-20240620',
          ollama: 'llama3',
        },
      },
      providerConfigs: {
        openai: {
          baseUrl: 'https://api.openai.com/v1',
          model: '',
        },
        ollama: {
          baseUrl: 'http://localhost:11434',
          model: 'llama3',
        },
      },
      aiRequestTimeoutMs: 60_000,
      systemPrompt: DEFAULT_SYSTEM_PROMPT,
      knowledgeBases: [DEFAULT_KNOWLEDGE_BASE],
    });
    expect(state.setDomainLastAuthenticatedSelectionForUser).toBeTypeOf(
      'function'
    );
    expect(state).not.toHaveProperty('setAiLastAuthenticatedSelectionForUser');
    expect(state).not.toHaveProperty('setSttLastAuthenticatedSelectionForUser');
    expect(state).not.toHaveProperty('aiLastAuthenticatedSelectionByUser');
    expect(state).not.toHaveProperty('sttLastAuthenticatedSelectionByUser');
  });

  it('updates overlay opacity', () => {
    useSettingsStore.getState().setOverlayOpacity(70);
    expect(useSettingsStore.getState().overlayOpacity).toBe(70);
  });

  it('stores language preference', () => {
    useSettingsStore.getState().setLanguage('en');
    expect(useSettingsStore.getState().language).toBe('en');
  });

  it('toggles always on top', () => {
    useSettingsStore.getState().toggleAlwaysOnTop();
    expect(useSettingsStore.getState().alwaysOnTop).toBe(true);
  });

  it('stores selected audio device id', () => {
    useSettingsStore.getState().setSelectedAudioDeviceId('device-1');
    expect(useSettingsStore.getState().selectedAudioDeviceId).toBe('device-1');
  });

  it('stores local audio capture switch and device separately', () => {
    useSettingsStore.getState().setLocalAudioCaptureEnabled(true);
    useSettingsStore.getState().setLocalAudioDeviceId('local-device');

    expect(useSettingsStore.getState().localAudioCaptureEnabled).toBe(true);
    expect(useSettingsStore.getState().localAudioDeviceId).toBe('local-device');
    expect(useSettingsStore.getState().selectedAudioDeviceId).toBe('system');
  });

  it('stores STT auto-commit silence', () => {
    useSettingsStore.getState().setSttAutoCommitSilenceMs(1200);
    expect(useSettingsStore.getState().sttAutoCommitSilenceMs).toBe(1200);
  });

  it('stores STT auto-commit minimum characters', () => {
    useSettingsStore.getState().setSttAutoCommitMinChars(12);
    expect(useSettingsStore.getState().sttAutoCommitMinChars).toBe(12);
  });

  it('stores question format strategy', () => {
    useSettingsStore.getState().setQuestionFormatStrategy('structured');
    expect(useSettingsStore.getState().questionFormatStrategy).toBe(
      'structured'
    );
  });

  it('stores the active AI Provider only through a complete Binding', () => {
    const binding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'ollama',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'credential-a',
      modelId: 'qwen3',
      validation: 'valid',
    });
    useSettingsStore.getState().setCapabilityRoute(binding);

    const state = useSettingsStore.getState();
    const selection = state.capabilitySelectionByDomain.ai;
    const activeBinding = selection
      ? resolveCapabilitySelectionBinding(
          selection,
          Object.values(state.capabilityBindingsById)
        )
      : null;
    expect(activeBinding).toMatchObject({
      providerId: 'ollama',
      source: 'byok',
      credentialId: 'credential-a',
      modelId: 'qwen3',
    });
    expect(state).not.toHaveProperty('selectedProviderByDomain');
    expect(state).not.toHaveProperty('aiProvider');
  });

  it('stores a task model as a full binding and clears it back to inherit', () => {
    const baseBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'credential-a',
      modelId: 'base-model',
      validation: 'valid',
    });
    useSettingsStore.getState().setCapabilityRoute(baseBinding);
    useSettingsStore
      .getState()
      .setAiTaskCapabilityModel('interview-context-resume', 'task-model');

    const selected =
      useSettingsStore.getState().capabilitySelectionByTask[
        'interview-context-resume'
      ];
    const taskBinding = selected
      ? useSettingsStore.getState().capabilityBindingsById[selected.bindingId]
      : undefined;
    expect(taskBinding).toMatchObject({
      providerId: 'openai',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'credential-a',
      modelId: 'task-model',
    });

    useSettingsStore
      .getState()
      .setAiTaskCapabilityModel('interview-context-resume', null);
    expect(useSettingsStore.getState().capabilitySelectionByTask).toEqual({});
  });

  it('does not expose a second active Provider state beside formal selections', () => {
    const state = useSettingsStore.getState();
    expect(state).not.toHaveProperty('selectedProviderByDomain');
    expect(state.capabilitySelectionByDomain.stt).toBeDefined();
    expect(state.capabilitySelectionByDomain.ocr).toBeUndefined();
  });

  it('does not create legacy provider source mirrors when selecting source by domain', () => {
    useSettingsStore
      .getState()
      .setDomainProviderSource('ai', 'ollama', 'server');
    useSettingsStore
      .getState()
      .setDomainProviderSource('stt', 'tencent-asr', 'server');
    useSettingsStore
      .getState()
      .setDomainProviderSource('embedding', 'openai', 'byok');

    expect(useSettingsStore.getState().providerSourceByDomain).toMatchObject({
      ai: { ollama: 'server' },
      stt: {},
      embedding: { openai: 'byok' },
    });
    expect(useSettingsStore.getState()).not.toHaveProperty('aiProviderSource');
    expect(useSettingsStore.getState()).not.toHaveProperty(
      'embeddingProviderSource'
    );
  });

  it('stores available AI providers', () => {
    useSettingsStore.getState().setAiAvailableProviders(['openai', 'ollama']);
    expect(useSettingsStore.getState().aiAvailableProviders).toEqual([
      'openai',
      'ollama',
    ]);
  });

  it('stores aliyun-mock provider selection and source in the capability domain', () => {
    const binding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'aliyun-mock',
      serviceId: 'llm',
      source: 'server',
      modelId: 'mock-model',
      validation: 'valid',
    });
    useSettingsStore.getState().setCapabilityRoute(binding);
    useSettingsStore.getState().setAiAvailableProviders(['aliyun-mock']);

    const state = useSettingsStore.getState();
    expect(state.capabilityBindingsById[binding.bindingId]).toEqual(binding);
    expect(state.capabilitySelectionByDomain.ai?.bindingId).toBe(
      binding.bindingId
    );
    expect(state.providerSourceByDomain.ai['aliyun-mock']).toBe('server');
    expect(state).not.toHaveProperty('aiProvider');
    expect(state).not.toHaveProperty('aiProviderSource');
    expect(state.aiAvailableProviders).toContain('aliyun-mock');
  });

  it('stores server-managed AI providers independently', () => {
    useSettingsStore.getState().setAiServerManagedProviders(['ollama']);
    expect(useSettingsStore.getState().aiServerManagedProviders).toEqual([
      'ollama',
    ]);
    expect(
      useSettingsStore.getState().serverManagedProvidersByDomain.embedding
    ).toEqual(['ollama']);
  });

  it('stores AI last-validated timestamps', () => {
    useSettingsStore.getState().setAiLastValidatedAt({
      openai: 1710000000000,
      claude: null,
      aliyun: null,
      ollama: 1710000001000,
    });
    expect(useSettingsStore.getState().aiLastValidatedAt).toEqual({
      openai: 1710000000000,
      claude: null,
      aliyun: null,
      ollama: 1710000001000,
    });
    expect(
      useSettingsStore.getState().lastValidatedAtByDomain.embedding
    ).toEqual({
      aliyun: null,
      openai: 1710000000000,
      ollama: 1710000001000,
    });
  });

  it('does not update state when AI last-validated timestamps are unchanged', () => {
    const before = useSettingsStore.getState();
    useSettingsStore.getState().setAiLastValidatedAt({
      openai: null,
      claude: null,
      aliyun: null,
      ollama: null,
    });
    const after = useSettingsStore.getState();
    expect(after).toBe(before);
  });

  it('stores remember-auth-session preference', () => {
    useSettingsStore.getState().setRememberAuthSession(false);
    expect(useSettingsStore.getState().rememberAuthSession).toBe(false);
  });

  it('stores STT last-validated timestamps', () => {
    useSettingsStore.getState().setSttLastValidatedAt({
      macos: 1710000002000,
      openai: null,
      'tencent-asr': null,
    });
    expect(useSettingsStore.getState().sttLastValidatedAt).toEqual({
      macos: 1710000002000,
      openai: null,
      'tencent-asr': null,
    });
  });

  it('stores OpenAI non-sensitive runtime configuration', () => {
    useSettingsStore
      .getState()
      .setProviderRuntimeConfigField(
        'openai',
        'baseUrl',
        'https://example.com'
      );
    useSettingsStore
      .getState()
      .setProviderRuntimeConfigField('openai', 'model', 'gpt-4o-mini');

    expect(useSettingsStore.getState().providerConfigs.openai?.baseUrl).toBe(
      'https://example.com'
    );
    expect(useSettingsStore.getState().providerConfigs.openai?.model).toBe(
      'gpt-4o-mini'
    );
  });

  it('stores Claude model selection', () => {
    useSettingsStore
      .getState()
      .setProviderRuntimeConfigField(
        'claude',
        'model',
        'claude-3-5-haiku-20241022'
      );
    expect(useSettingsStore.getState().selectedModelByDomain.ai.claude).toBe(
      'claude-3-5-haiku-20241022'
    );
  });

  it('stores Ollama configuration', () => {
    useSettingsStore
      .getState()
      .setProviderRuntimeConfigField(
        'ollama',
        'baseUrl',
        'http://localhost:11434'
      );
    useSettingsStore
      .getState()
      .setOllamaServerBaseUrl('http://server-ollama:11434');
    useSettingsStore
      .getState()
      .setProviderRuntimeConfigField('ollama', 'model', 'llama3');

    expect(useSettingsStore.getState().providerConfigs.ollama?.baseUrl).toBe(
      'http://localhost:11434'
    );
    expect(useSettingsStore.getState().ollamaServerBaseUrl).toBe(
      'http://server-ollama:11434'
    );
    expect(useSettingsStore.getState().providerConfigs.ollama?.model).toBe(
      'llama3'
    );
  });

  it('does not retain BYOK secrets in the global settings store', () => {
    expect(useSettingsStore.getState()).not.toHaveProperty('openAiApiKey');
    expect(
      useSettingsStore.getState().providerConfigs.openai
    ).not.toHaveProperty('apiKey');
    expect(
      useSettingsStore.getState().providerConfigs.ollama
    ).not.toHaveProperty('apiKey');
  });

  it('isolates BYOK model catalogs by frozen credential while preserving Server catalogs', () => {
    const settings = useSettingsStore.getState();

    settings.setCapabilityModelCatalog('ai', 'aliyun', 'byok', ['qwen-key-a'], {
      secretsProfileId: 'profile-a',
      credentialId: 'key-a',
    });
    settings.setCapabilityModelCatalog('ai', 'aliyun', 'byok', ['qwen-key-b'], {
      secretsProfileId: 'profile-a',
      credentialId: 'key-b',
    });
    settings.setCapabilityModelCatalog('ai', 'aliyun', 'server', [
      'qwen-server',
    ]);
    settings.setCapabilityModelCatalog('embedding', 'aliyun', 'server', [
      'text-embedding-v3',
    ]);
    settings.setCapabilityModelCatalog('ai', 'aliyun', 'byok', [], {
      secretsProfileId: 'profile-a',
      credentialId: 'key-a',
    });

    const catalogs = useSettingsStore.getState().capabilityModelCatalogs;
    expect(
      getCapabilityModelCatalog({
        catalogs,
        domain: 'ai',
        providerId: 'aliyun',
        source: 'byok',
        credential: { secretsProfileId: 'profile-a', credentialId: 'key-a' },
      })
    ).toEqual([]);
    expect(
      getCapabilityModelCatalog({
        catalogs,
        domain: 'ai',
        providerId: 'aliyun',
        source: 'byok',
        credential: { secretsProfileId: 'profile-a', credentialId: 'key-b' },
      })
    ).toEqual(['qwen-key-b']);
    expect(
      getCapabilityModelCatalog({
        catalogs,
        domain: 'ai',
        providerId: 'aliyun',
        source: 'server',
      })
    ).toEqual(['qwen-server']);
    expect(
      getCapabilityModelCatalog({
        catalogs,
        domain: 'embedding',
        providerId: 'aliyun',
        source: 'server',
      })
    ).toEqual(['text-embedding-v3']);
    expect(
      getCapabilityModelCatalog({
        catalogs,
        domain: 'ai',
        providerId: 'aliyun',
        source: 'byok',
      } as Parameters<typeof getCapabilityModelCatalog>[0])
    ).toBeUndefined();
  });

  it('removes one BYOK credential and its snapshots while preserving other credentials and Server', () => {
    const settings = useSettingsStore.getState();
    const credentialA = {
      secretsProfileId: 'profile-a',
      credentialId: 'key-a',
    };
    const credentialB = {
      secretsProfileId: 'profile-a',
      credentialId: 'key-b',
    };

    settings.setCapabilityModelCatalog(
      'ai',
      'aliyun',
      'byok',
      ['qwen-a'],
      credentialA
    );
    settings.setCapabilityModelCatalog(
      'ai',
      'aliyun',
      'byok',
      ['qwen-b'],
      credentialB
    );
    settings.setCapabilityModelCatalog('ai', 'aliyun', 'server', [
      'qwen-server',
    ]);
    settings.setCapabilityModelCatalog(
      'embedding',
      'aliyun',
      'byok',
      ['embedding-a'],
      credentialA
    );
    settings.setCapabilityModelCatalog(
      'embedding',
      'aliyun',
      'byok',
      ['embedding-b'],
      credentialB
    );
    settings.setCapabilityModelCatalog('embedding', 'aliyun', 'server', [
      'embedding-server',
    ]);
    const bindingA = createCapabilityBinding({
      domain: 'ai',
      providerId: 'aliyun',
      serviceId: 'chat',
      source: 'byok',
      ...credentialA,
      modelId: 'qwen-a',
      validation: 'valid',
    });
    const bindingB = createCapabilityBinding({
      domain: 'ai',
      providerId: 'aliyun',
      serviceId: 'chat',
      source: 'byok',
      ...credentialB,
      modelId: 'qwen-b',
      validation: 'valid',
    });
    settings.upsertCapabilityBinding(bindingA);
    settings.setCapabilityRoute(bindingB);
    settings.setAiModelCapabilitiesBySource({
      aliyun: {
        byok: {
          [createCapabilityCredentialKey(credentialA)]: {
            'qwen-a': { reasoning: { supported: true } },
          },
          [createCapabilityCredentialKey(credentialB)]: {
            'qwen-b': { reasoning: { supported: false } },
          },
        },
        server: {
          'qwen-server': { reasoning: { supported: true } },
        },
      },
    });

    useSettingsStore
      .getState()
      .removeByokCredentialReferences('aliyun', credentialB);

    const afterDelete = useSettingsStore.getState();
    const catalogs = afterDelete.capabilityModelCatalogs;
    expect(
      getCapabilityModelCatalog({
        catalogs,
        domain: 'ai',
        providerId: 'aliyun',
        source: 'byok',
        credential: credentialA,
      })
    ).toEqual(['qwen-a']);
    expect(
      getCapabilityModelCatalog({
        catalogs,
        domain: 'ai',
        providerId: 'aliyun',
        source: 'byok',
        credential: credentialB,
      })
    ).toBeUndefined();
    expect(
      getCapabilityModelCatalog({
        catalogs,
        domain: 'ai',
        providerId: 'aliyun',
        source: 'server',
      })
    ).toEqual(['qwen-server']);
    expect(
      getCapabilityModelCatalog({
        catalogs,
        domain: 'embedding',
        providerId: 'aliyun',
        source: 'byok',
        credential: credentialA,
      })
    ).toEqual(['embedding-a']);
    expect(
      getCapabilityModelCatalog({
        catalogs,
        domain: 'embedding',
        providerId: 'aliyun',
        source: 'byok',
        credential: credentialB,
      })
    ).toBeUndefined();
    expect(
      getCapabilityModelCatalog({
        catalogs,
        domain: 'embedding',
        providerId: 'aliyun',
        source: 'server',
      })
    ).toEqual(['embedding-server']);

    const capabilities =
      useSettingsStore.getState().aiModelCapabilitiesBySource;
    expect(
      resolveModelCapabilitiesForSource({
        modelCapabilitiesBySource: capabilities,
        providerId: 'aliyun',
        source: 'byok',
        credential: credentialA,
      })
    ).toEqual({
      'qwen-a': { reasoning: { supported: true } },
    });
    expect(
      resolveModelCapabilitiesForSource({
        modelCapabilitiesBySource: capabilities,
        providerId: 'aliyun',
        source: 'byok',
        credential: credentialB,
      })
    ).toBeUndefined();
    expect(
      resolveModelCapabilitiesForSource({
        modelCapabilitiesBySource: capabilities,
        providerId: 'aliyun',
        source: 'server',
      })
    ).toEqual({
      'qwen-server': { reasoning: { supported: true } },
    });
    expect(afterDelete.capabilityBindingsById[bindingA.bindingId]).toEqual(
      bindingA
    );
    expect(
      afterDelete.capabilityBindingsById[bindingB.bindingId]
    ).toBeUndefined();
    expect(afterDelete.capabilitySelectionByDomain.ai).toBeUndefined();
  });

  it('syncs selected ai model when generic provider config setter updates model', () => {
    useSettingsStore
      .getState()
      .setProviderRuntimeConfigField('openai', 'model', 'gpt-5-mini');

    expect(useSettingsStore.getState().providerConfigs.openai?.model).toBe(
      'gpt-5-mini'
    );
    expect(useSettingsStore.getState().selectedModelByDomain.ai.openai).toBe(
      'gpt-5-mini'
    );
  });

  it('stores embedding provider configuration in the capability domain', () => {
    const binding = createCapabilityBinding({
      domain: 'embedding',
      providerId: 'ollama',
      serviceId: 'embedding',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'credential-a',
      validation: 'valid',
    });
    useSettingsStore.getState().setCapabilityRoute(binding);
    useSettingsStore.getState().setEmbeddingModel('embeddinggemma');

    const state = useSettingsStore.getState();
    expect(
      state.capabilityBindingsById[
        state.capabilitySelectionByDomain.embedding?.bindingId ?? ''
      ]?.providerId
    ).toBe('ollama');
    expect(state.selectedModelByDomain.embedding.ollama).toBe('embeddinggemma');
    expect(state).not.toHaveProperty('embeddingProvider');
    expect(state).not.toHaveProperty('embeddingModel');
  });

  it('binds embedding model to domain-selected provider', () => {
    const binding = createCapabilityBinding({
      domain: 'embedding',
      providerId: 'aliyun',
      serviceId: 'embedding',
      source: 'byok',
      secretsProfileId: 'aliyun-default',
      credentialId: 'aliyun-key',
      validation: 'valid',
    });
    useSettingsStore.getState().setCapabilityRoute(binding);

    useSettingsStore.getState().setEmbeddingModel('text-embedding-v4');

    const state = useSettingsStore.getState();
    expect(state.selectedModelByDomain.embedding.aliyun).toBe(
      'text-embedding-v4'
    );
    expect(state.capabilitySelectionByDomain.embedding?.modelId).toBe(
      'text-embedding-v4'
    );
    expect(
      state.capabilityBindingsById[
        state.capabilitySelectionByDomain.embedding?.bindingId ?? ''
      ]?.credentialId
    ).toBe('aliyun-key');
    expect(useSettingsStore.getState()).not.toHaveProperty('embeddingModel');
  });

  it('does not bind embedding model when no domain provider is selected', () => {
    useSettingsStore.setState(state => ({
      ...state,
      selectedModelByDomain: {
        ...state.selectedModelByDomain,
        embedding: {
          ...state.selectedModelByDomain.embedding,
          ollama: '',
        },
      },
    }));

    useSettingsStore.getState().setEmbeddingModel('embeddinggemma');

    expect(
      useSettingsStore.getState().selectedModelByDomain.embedding.ollama
    ).toBe('');
    expect(useSettingsStore.getState()).not.toHaveProperty('embeddingModel');
  });

  it('stores AI request timeout', () => {
    useSettingsStore.getState().setAiRequestTimeoutMs(5000);
    expect(useSettingsStore.getState().aiRequestTimeoutMs).toBe(5000);
  });

  it('stores system prompt directives', () => {
    useSettingsStore
      .getState()
      .setSystemPrompt('return helpful answers and include the question token');
    expect(useSettingsStore.getState().systemPrompt).toBe(
      'return helpful answers and include the question token'
    );
  });

  it('stores memory toggle settings', () => {
    useSettingsStore.getState().setShortTermMemoryEnabled(true);
    useSettingsStore.getState().setLongTermMemoryEnabled(true);

    expect(useSettingsStore.getState().shortTermMemoryEnabled).toBe(true);
    expect(useSettingsStore.getState().longTermMemoryEnabled).toBe(true);
  });

  it('保存自动提问开关，默认不启用', () => {
    expect(useSettingsStore.getState().autoQuestionEnabled).toBe(false);
    useSettingsStore.getState().setAutoQuestionEnabled(true);
    expect(useSettingsStore.getState().autoQuestionEnabled).toBe(true);
  });

  it('stores memory count settings', () => {
    useSettingsStore.getState().setShortTermMemoryCount(5);
    useSettingsStore.getState().setLongTermMemoryTopK(6);

    expect(useSettingsStore.getState().shortTermMemoryCount).toBe(5);
    expect(useSettingsStore.getState().longTermMemoryTopK).toBe(6);
  });

  it('rejects non-UI fields at the type level', () => {
    type SettingsState = ReturnType<typeof useSettingsStore.getState>;
    // @ts-expect-error UI store should not accept domain state fields.
    const invalidState: SettingsState = { aiState: 'nope' };
    void invalidState;
    expect(true).toBe(true);
  });

  it('stores available STT providers in the capability domain', () => {
    useSettingsStore
      .getState()
      .setDomainAvailableProviders('stt', ['macos', 'openai']);
    expect(useSettingsStore.getState().availableProvidersByDomain.stt).toEqual([
      'macos',
      'openai',
    ]);
  });

  it('persists provider and model selections for post-login recovery', () => {
    const partialize = useSettingsStore.persist.getOptions().partialize;
    if (!partialize) {
      throw new Error('settings store partialize is required');
    }

    const aiBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'ollama',
      serviceId: 'llm',
      source: 'server',
      modelId: 'llama3.1',
      validation: 'valid',
    });
    const sttBinding = createCapabilityBinding({
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'tencent-realtime',
      source: 'server',
      validation: 'valid',
    });
    useSettingsStore.getState().setCapabilityRoute(aiBinding);
    useSettingsStore.getState().setCapabilityRoute(sttBinding);
    useSettingsStore.setState({
      domainLastAuthenticatedSelectionByUser: {
        user_1: {
          ai: { provider: 'ollama', source: 'server', model: 'llama3.1' },
          stt: { provider: 'tencent-asr', source: 'server', model: null },
          embedding: { provider: null, source: null, model: null },
          tts: { provider: null, source: null, model: null },
          ocr: { provider: null, source: null, model: null },
        },
      },
      providerSourceByDomain: {
        ...useSettingsStore.getState().providerSourceByDomain,
        ai: {
          ...useSettingsStore.getState().providerSourceByDomain.ai,
          ollama: 'server',
        },
      },
      aiServerManagedProviders: ['ollama'],
      providerConfigs: {
        ...useSettingsStore.getState().providerConfigs,
        ollama: {
          ...useSettingsStore.getState().providerConfigs.ollama,
          model: 'llama3.1',
        },
      },
      selectedModelByDomain: {
        ...useSettingsStore.getState().selectedModelByDomain,
        ai: {
          ...useSettingsStore.getState().selectedModelByDomain.ai,
          ollama: 'llama3.1',
        },
      },
    });

    const persisted = partialize(useSettingsStore.getState()) as {
      domainLastAuthenticatedSelectionByUser: Record<
        string,
        Record<
          string,
          {
            provider: string | null;
            source: string | null;
            model: string | null;
          }
        >
      >;
      providerSourceByDomain: {
        ai: Record<string, string>;
      };
      aiServerManagedProviders: string[];
      capabilitySelectionByDomain: typeof DEFAULT_SETTINGS.capabilitySelectionByDomain;
      selectedModelByDomain: {
        ai: Record<string, string>;
      };
    };
    expect(persisted).not.toHaveProperty('selectedProviderByDomain');
    expect(persisted.capabilitySelectionByDomain).toMatchObject({
      ai: { bindingId: aiBinding.bindingId },
      stt: { bindingId: sttBinding.bindingId },
    });
    expect(persisted.domainLastAuthenticatedSelectionByUser.user_1.ai).toEqual({
      provider: 'ollama',
      source: 'server',
      model: 'llama3.1',
    });
    expect(persisted.domainLastAuthenticatedSelectionByUser.user_1.stt).toEqual(
      {
        provider: 'tencent-asr',
        source: 'server',
        model: null,
      }
    );
    expect(persisted.providerSourceByDomain.ai.ollama).toBe('server');
    expect(persisted.aiServerManagedProviders).toEqual(['ollama']);
    expect(persisted.selectedModelByDomain.ai.ollama).toBe('llama3.1');
    expect(persisted).not.toHaveProperty('aiLastAuthenticatedSelectionByUser');
    expect(persisted).not.toHaveProperty('sttLastAuthenticatedSelectionByUser');
  });

  it('does not persist legacy provider fields', () => {
    const partialize = useSettingsStore.persist.getOptions().partialize;
    if (!partialize) {
      throw new Error('settings store partialize is required');
    }

    useSettingsStore.setState(state => ({
      ...state,
      providerSourceByDomain: {
        ...state.providerSourceByDomain,
        ai: {
          ...state.providerSourceByDomain.ai,
          ollama: 'server',
        },
        stt: {
          ...state.providerSourceByDomain.stt,
          'tencent-asr': 'server',
        },
      },
    }));

    const persisted = partialize(useSettingsStore.getState()) as Record<
      string,
      unknown
    >;

    /** 中文：活动 Provider 只持久化在正式 Binding/Selection 中，不保存第二份镜像。 */
    expect(persisted).not.toHaveProperty('selectedProviderByDomain');
    expect(persisted.providerSourceByDomain).toMatchObject({
      ai: {
        ollama: 'server',
      },
      stt: {
        'tencent-asr': 'server',
      },
    });
    expect(persisted).not.toHaveProperty('aiProvider');
    expect(persisted).not.toHaveProperty('sttProvider');
    expect(persisted).not.toHaveProperty('aiProviderSource');
  });

  it('does not persist legacy embedding fields when domain selections exist', () => {
    const partialize = useSettingsStore.persist.getOptions().partialize;
    if (!partialize) {
      throw new Error('settings store partialize is required');
    }

    useSettingsStore.setState(state => ({
      ...state,
      selectedModelByDomain: {
        ...state.selectedModelByDomain,
        embedding: {
          ...state.selectedModelByDomain.embedding,
          aliyun: 'text-embedding-v4',
        },
      },
    }));

    const persisted = partialize(useSettingsStore.getState()) as Record<
      string,
      unknown
    >;

    expect(persisted).not.toHaveProperty('selectedProviderByDomain');
    expect(persisted.selectedModelByDomain).toMatchObject({
      embedding: {
        aliyun: 'text-embedding-v4',
      },
    });
    expect(persisted).not.toHaveProperty('embeddingProvider');
    expect(persisted).not.toHaveProperty('embeddingModel');
  });

  it('does not persist legacy embedding provider source when domain source exists', () => {
    const partialize = useSettingsStore.persist.getOptions().partialize;
    if (!partialize) {
      throw new Error('settings store partialize is required');
    }

    useSettingsStore.setState(state => ({
      providerSourceByDomain: {
        ...state.providerSourceByDomain,
        embedding: {
          ...state.providerSourceByDomain.embedding,
          ollama: 'byok',
          aliyun: 'server',
        },
      },
    }));

    const persisted = partialize(useSettingsStore.getState()) as Record<
      string,
      unknown
    >;

    expect(persisted.providerSourceByDomain).toMatchObject({
      embedding: {
        ollama: 'byok',
        aliyun: 'server',
      },
    });
    expect(persisted).not.toHaveProperty('embeddingProviderSource');
  });

  it('does not persist sensitive provider credentials', () => {
    const partialize = useSettingsStore.persist.getOptions().partialize;
    if (!partialize) {
      throw new Error('settings store partialize is required');
    }

    useSettingsStore.setState({
      providerConfigs: {
        ...useSettingsStore.getState().providerConfigs,
        openai: {
          apiKey: 'sk-provider',
          baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
          model: 'qwen-flash',
        },
      },
      ollamaServerBaseUrl: 'http://server-ollama:11434',
      tencentAsrSecretId: 'id-secret',
      tencentAsrSecretKey: 'key-secret',
    } as never);

    const persisted = partialize(useSettingsStore.getState()) as Record<
      string,
      unknown
    >;
    expect(persisted).not.toHaveProperty('openAiApiKey');
    expect(persisted).not.toHaveProperty('ollamaApiKey');
    expect(persisted).not.toHaveProperty('ollamaBaseUrl');
    expect(persisted).not.toHaveProperty('ollamaServerBaseUrl');
    expect(persisted).not.toHaveProperty('tencentAsrSecretId');
    expect(persisted).not.toHaveProperty('tencentAsrSecretKey');
    expect(persisted).not.toHaveProperty('openAiModel');
    expect(persisted).not.toHaveProperty('claudeModel');
    expect(persisted).not.toHaveProperty('ollamaModel');
    expect(persisted.providerConfigs).toMatchObject({
      openai: {
        baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
        model: 'qwen-flash',
      },
    });
    expect(
      (persisted.providerConfigs as Record<string, unknown>).openai
    ).not.toMatchObject({
      apiKey: 'sk-provider',
    });
  });

  it('persists byok active profile id as non-sensitive reference', () => {
    const partialize = useSettingsStore.persist.getOptions().partialize;
    if (!partialize) {
      throw new Error('settings store partialize is required');
    }
    useSettingsStore.getState().setByokActiveProfileId('work');
    const persisted = partialize(useSettingsStore.getState()) as Record<
      string,
      unknown
    >;
    expect(persisted.byokActiveProfileId).toBe('work');
  });

  it('持久化通用默认思考意图，不包含供应商或密钥', () => {
    useSettingsStore.getState().setAiDefaultReasoning({ mode: 'disabled' });
    const persisted = useSettingsStore.persist.getOptions().partialize!(useSettingsStore.getState()) as Record<string, unknown>;
    expect(persisted.aiDefaultReasoning).toEqual({ mode: 'disabled' });
  });

  it('guardrails: persisted settings keys must not contain sensitive names', () => {
    const partialize = useSettingsStore.persist.getOptions().partialize;
    if (!partialize) {
      throw new Error('settings store partialize is required');
    }
    const persisted = partialize(useSettingsStore.getState()) as Record<
      string,
      unknown
    >;
    const sensitivePattern = /apikey|secret|token|authorization|credential/i;
    expect(sensitivePattern.test('openAiApiKey')).toBe(true);
    expect(sensitivePattern.test('tencentAsrSecretKey')).toBe(true);
    for (const key of Object.keys(persisted)) {
      // 生成额度是正整数偏好，不是鉴权 Token；仅允许这一精确字段。
      if (key === 'aiDefaultMaxOutputTokens') {
        expect(Number.isInteger(persisted[key])).toBe(true);
        expect(persisted[key]).toBeGreaterThan(0);
        continue;
      }
      expect(sensitivePattern.test(key)).toBe(false);
    }
  });
});
