// Unit tests for the interview runtime singleton wiring.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCapabilityBindingId } from 'shared/capabilities/capabilitySelection';
import {
  resetLocalAudioBindingTargetForTests,
  setLocalAudioBindingTarget,
} from 'renderer/application/runtime/bootstrap/localAudioBindingTarget';

/** 中文：运行时测试模拟 preload 提供的真实四域能力目录快照。 */
const runtimeCapabilitySnapshot = Object.freeze({
  /** 中文：本文件只验证 STT/Embedding 运行时接线，其他域保持最小目录。 */
  providersByDomain: Object.freeze({
    ai: Object.freeze([]),
    embedding: Object.freeze(['ollama', 'openai', 'aliyun']),
    ocr: Object.freeze(['local-tesseract']),
  }),
  /** 中文：覆盖本文件使用的内置 STT Service。 */
  sttServiceKeys: Object.freeze([
    'openai:openai-window',
    'tencent-asr:tencent-sentence',
    'macos:macos-native',
  ]),
});

const sttFacade = {
  startListening: vi.fn().mockResolvedValue(undefined),
  stopListening: vi.fn().mockResolvedValue(undefined),
  updateConfig: vi.fn().mockResolvedValue(undefined),
};
const aiFacade = {
  generateAnswerResult: vi.fn().mockResolvedValue({
    summary: 'summary',
    keyPoints: ['point'],
  }),
};
const sttEvents = {
  onEvent: vi.fn().mockReturnValue(() => undefined),
};
const localAudioCapture = {
  start: vi.fn().mockResolvedValue(undefined),
  stop: vi.fn().mockResolvedValue(undefined),
};
const replayViewState = {
  selectedSession: null as
    | {
        id?: string;
        metadata?: Record<string, unknown>;
      }
    | null,
  selectedSessionId: null as string | null,
  cards: [] as Array<{ cardId: string }>,
};
const appViewState = {
  interviewMode: 'interviewee',
  status: 'idle',
  stt: { status: 'idle' },
  ai: { status: 'idle' },
  cards: {
    activeCardId: null as string | null,
  },
};
const bindLocalAudioSegment = vi.fn().mockResolvedValue({ kind: 'bound' });
const bindAudioSegment = vi.fn().mockResolvedValue({ kind: 'stored_unbound' });
const updateInterviewReplayRuntimeMemoryDeps = vi.fn();
const serviceInstances: MockInterviewApplicationService[] = [];

class MockInterviewApplicationService {
  public readonly options;
  public readonly setSttAutoCommitConfig = vi.fn();
  public readonly setQuestionFormatStrategy = vi.fn();
  public readonly setAiRequestTimeoutMs = vi.fn();
  public readonly setMemoryConfig = vi.fn();
  public readonly updateMemoryDeps = vi.fn();
  public readonly getViewState = vi.fn(() => appViewState);

  constructor(deps: { options?: Record<string, unknown> }) {
    this.options = deps.options ?? {};
    serviceInstances.push(this);
  }
}

vi.mock('renderer/facade/preload/PreloadInterviewFacade', () => ({
  createPreloadInterviewFacade: () => ({
    sttFacade,
    aiFacade,
    sttEvents,
    localAudioCapture,
    sttEventSubscriptionFacade: undefined,
  }),
}));

vi.mock('renderer/application/domain/interview/InterviewApplicationService', () => ({
  InterviewApplicationService: MockInterviewApplicationService,
}));

vi.mock('renderer/application/runtime/bootstrap/interviewReplayRuntime', () => ({
  getInterviewReplayRuntime: () => ({
    service: {
      getViewState: () => replayViewState,
      bindLocalAudioSegment,
      bindAudioSegment,
    },
  }),
  updateInterviewReplayRuntimeMemoryDeps,
}));

describe('getInterviewRuntime', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetLocalAudioBindingTargetForTests();
    vi.stubGlobal('window', {
      App: {
        capabilities: {
          /** 中文：模拟应用唯一 Runtime Registry 的可执行目录。 */
          getSnapshot: () => runtimeCapabilitySnapshot,
        },
      },
    });
    serviceInstances.length = 0;
    replayViewState.selectedSession = null;
    replayViewState.selectedSessionId = null;
    replayViewState.cards = [];
    appViewState.interviewMode = 'interviewee';
    appViewState.cards.activeCardId = null;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it(
    'returns a singleton instance and reacts to settings changes',
    async () => {
      const settingsModule = await import(
        'renderer/store/settings/useSettingsStore'
      );
      const { useSettingsStore } = settingsModule;
      useSettingsStore.setState({
        sttAutoCommitSilenceMs: 900,
        sttAutoCommitMinChars: 6,
        questionFormatStrategy: 'basic',
      });
      const module = await import(
        'renderer/application/runtime/bootstrap/interviewRuntime'
      );
      const runtime = module.getInterviewRuntime();
      const spy = vi.spyOn(runtime.service, 'setSttAutoCommitConfig');

      useSettingsStore.getState().setSttAutoCommitSilenceMs(1200);

      expect(module.getInterviewRuntime()).toBe(runtime);
      expect(spy).toHaveBeenCalled();
    },
    30_000
  );

  it('Embedding 设置变化时同步更新主运行时与已创建的 replay Runtime 依赖', async () => {
    const settingsModule = await import('renderer/store/settings/useSettingsStore');
    const { useSettingsStore } = settingsModule;
    const module = await import(
      'renderer/application/runtime/bootstrap/interviewRuntime'
    );
    module.resetInterviewRuntimeForStories();
    const embeddingBindingId = createCapabilityBindingId({
      domain: 'embedding',
      providerId: 'ollama',
      serviceId: 'embedding',
      source: 'byok',
      secretsProfileId: 'default',
      credentialId: 'ollama-local',
      modelId: 'nomic-embed-text',
    });
    useSettingsStore.setState(state => ({
      ...state,
      selectedModelByDomain: {
        ...state.selectedModelByDomain,
        embedding: {
          ...state.selectedModelByDomain.embedding,
          ollama: 'nomic-embed-text',
        },
      },
      /** 中文：测试以正式 Ollama Embedding Binding 作为唯一活动路由。 */
      capabilityBindingsById: {
        ...state.capabilityBindingsById,
        [embeddingBindingId]: {
          bindingId: embeddingBindingId,
          domain: 'embedding',
          providerId: 'ollama',
          serviceId: 'embedding',
          source: 'byok',
          secretsProfileId: 'default',
          credentialId: 'ollama-local',
          modelId: 'nomic-embed-text',
          validation: 'valid',
        },
      },
      capabilitySelectionByDomain: {
        ...state.capabilitySelectionByDomain,
        embedding: {
          domain: 'embedding',
          bindingId: embeddingBindingId,
          modelId: 'nomic-embed-text',
        },
      },
    }));
    const runtime = module.getInterviewRuntime();
    const updateMainRuntimeMemoryDeps = vi.spyOn(
      runtime.service,
      'updateMemoryDeps'
    );
    updateInterviewReplayRuntimeMemoryDeps.mockClear();

    useSettingsStore.getState().setEmbeddingModel('nomic-embed-text-v2');

    expect(updateInterviewReplayRuntimeMemoryDeps).toHaveBeenCalledWith(
      expect.any(Object),
      expect.any(Object)
    );
    expect(updateMainRuntimeMemoryDeps).toHaveBeenCalledWith(
      expect.any(Object),
      expect.any(Object)
    );
  });

  it('uses domain stt provider/source as the canonical settings state', async () => {
    const settingsModule = await import('renderer/store/settings/useSettingsStore');
    const { useSettingsStore } = settingsModule;
    const module = await import(
      'renderer/application/runtime/bootstrap/interviewRuntime'
    );
    module.resetInterviewRuntimeForStories();
    const bindingId = createCapabilityBindingId({
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
      source: 'server',
    });
    useSettingsStore.setState(state => ({
      ...state,
      /** 中文：运行时测试显式选择 Tencent 一句话 Service，避免多 Service 路由歧义。 */
      selectedServiceByDomain: {
        ...state.selectedServiceByDomain,
        stt: {
          ...state.selectedServiceByDomain.stt,
          'tencent-asr': 'tencent-sentence',
        },
      },
      providerSourceByDomain: {
        ...state.providerSourceByDomain,
        stt: {
          ...state.providerSourceByDomain.stt,
          'tencent-asr': 'server',
        },
      },
      /** 中文：运行时选择必须由正式 Binding 冻结具体 STT Service 和来源。 */
      capabilityBindingsById: {
        ...state.capabilityBindingsById,
        [bindingId]: {
          bindingId,
          domain: 'stt',
          providerId: 'tencent-asr',
          serviceId: 'tencent-sentence',
          source: 'server',
          validation: 'valid',
        },
      },
      capabilitySelectionByDomain: {
        ...state.capabilitySelectionByDomain,
        stt: { domain: 'stt', bindingId },
      },
    }));
    const runtime = module.getInterviewRuntime();
    const getSttRoute = serviceInstances[0]?.options.getSttRoute as
      | (() => unknown)
      | undefined;
    const configSpy = vi.spyOn(runtime.service, 'setSttAutoCommitConfig');

    useSettingsStore.getState().setSttAutoCommitMinChars(7);

    expect(getSttRoute?.()).toMatchObject({
      domain: 'stt',
      providerId: 'tencent-asr',
      source: 'server',
    });
    expect(configSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        /** 中文：设置同步后的公共 STT 自动提交配置使用通用字段。 */
        silenceMs: expect.any(Number),
        /** 中文：验证设置层的句长阈值仍传入实时 STT。 */
        minChars: 7,
      })
    );
    expect(configSpy.mock.lastCall?.[0]).not.toHaveProperty(
      'tencentSecretId'
    );
  });

  it('正式 STT Selection 变化会触发 Runtime 同步', async () => {
    const settingsModule = await import(
      'renderer/store/settings/useSettingsStore'
    );
    const defaultsModule = await import(
      'renderer/store/settings/settingsStoreDefaults'
    );
    const { useSettingsStore } = settingsModule;
    const previousSettings = useSettingsStore.getState();
    const module = await import(
      'renderer/application/runtime/bootstrap/interviewRuntime'
    );
    module.resetInterviewRuntimeForStories();
    useSettingsStore.setState(defaultsModule.DEFAULT_SETTINGS);
    const runtime = module.getInterviewRuntime();
    const configSpy = vi.spyOn(runtime.service, 'setSttAutoCommitConfig');
    configSpy.mockClear();

    const bindingId = createCapabilityBindingId({
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'tencent-sentence',
      source: 'server',
    });
    useSettingsStore.setState(state => ({
      /** 中文：通过正式 Binding/Selection 更改当前 STT 路由。 */
      capabilityBindingsById: {
        ...state.capabilityBindingsById,
        [bindingId]: {
          bindingId,
          domain: 'stt',
          providerId: 'tencent-asr',
          serviceId: 'tencent-sentence',
          source: 'server',
          validation: 'valid',
        },
      },
      capabilitySelectionByDomain: {
        ...state.capabilitySelectionByDomain,
        stt: { domain: 'stt', bindingId },
      },
    }));

    expect(configSpy).toHaveBeenCalledOnce();

    useSettingsStore.setState(previousSettings);
    module.resetInterviewRuntimeForStories();
  });

  it('passes local audio capture dependency into application service options', async () => {
    const module = await import(
      'renderer/application/runtime/bootstrap/interviewRuntime'
    );
    module.resetInterviewRuntimeForStories();

    module.getInterviewRuntime();

    expect(serviceInstances[0]?.options.localAudioCapture).toBe(
      localAudioCapture
    );
    expect(typeof serviceInstances[0]?.options.getLocalAudioCaptureConfig).toBe(
      'function'
    );
  });

  it('stores finalized STT stop local audio as unbound even with an active card', async () => {
    const module = await import(
      'renderer/application/runtime/bootstrap/interviewRuntime'
    );
    module.resetInterviewRuntimeForStories();
    replayViewState.selectedSessionId = 'session-1';
    appViewState.cards.activeCardId = 'card-1';
    appViewState.interviewMode = 'interviewer';
    setLocalAudioBindingTarget({
      sessionId: 'session-1',
      activeCardId: 'card-1',
      mode: 'interviewer',
    });

    module.getInterviewRuntime();
    const bindFinalizedSegment = serviceInstances[0]?.options
      .onLocalAudioSegmentFinalized as
      | ((segment: {
          segmentId: string;
          durationSec: number;
          effectiveSpeechSec: number;
          storageRef: string;
          capturedAt: number;
          captureConfig: Record<string, string | number | boolean>;
        }) => Promise<void>)
      | undefined;

    await bindFinalizedSegment?.({
      segmentId: 'local-audio-1',
      durationSec: 2,
      effectiveSpeechSec: 2,
      storageRef: '/tmp/local.wav',
      capturedAt: 1_000,
      captureConfig: { mode: 'device' },
    });

    expect(bindAudioSegment).toHaveBeenCalledWith({
      sessionId: 'session-1',
      activeCardId: null,
      mode: 'interviewer',
      segment: expect.objectContaining({
        segmentId: 'local-audio-1',
        audioParty: 'local',
      }),
    });
  });

  it('stores finalized STT stop remote audio as unbound evidence', async () => {
    const module = await import(
      'renderer/application/runtime/bootstrap/interviewRuntime'
    );
    module.resetInterviewRuntimeForStories();
    replayViewState.selectedSessionId = 'session-1';
    appViewState.interviewMode = 'interviewee';

    module.getInterviewRuntime();
    const bindFinalizedSegment = serviceInstances[0]?.options
      .onRemoteAudioSegmentFinalized as
      | ((segment: {
          segmentId: string;
          durationSec: number;
          effectiveSpeechSec: number;
          storageRef: string;
          capturedAt: number;
          captureConfig: Record<string, string | number | boolean>;
        }) => Promise<void>)
      | undefined;

    await bindFinalizedSegment?.({
      segmentId: 'remote-audio-2',
      durationSec: 3,
      effectiveSpeechSec: 1,
      storageRef: '/tmp/remote-2.wav',
      capturedAt: 2_000,
      captureConfig: { mode: 'cloud' },
    });

    expect(bindAudioSegment).toHaveBeenCalledWith({
      sessionId: 'session-1',
      activeCardId: null,
      mode: 'interviewee',
      segment: expect.objectContaining({
        segmentId: 'remote-audio-2',
        audioParty: 'remote',
      }),
    });
  });

  it('does not fallback runtime stt provider to macos when selection is cleared', async () => {
    const settingsModule = await import('renderer/store/settings/useSettingsStore');
    const { useSettingsStore } = settingsModule;
    const module = await import(
      'renderer/application/runtime/bootstrap/interviewRuntime'
    );
    module.resetInterviewRuntimeForStories();
    useSettingsStore.setState(state => ({
      ...state,
      /** 中文：清除正式选择，不能只清除旧的 Provider 镜像字段。 */
      capabilitySelectionByDomain: {
        ...state.capabilitySelectionByDomain,
        stt: undefined,
      },
    }));
    module.getInterviewRuntime();
    const getSttRoute = serviceInstances[0]?.options.getSttRoute as
      | (() => unknown)
      | undefined;

    useSettingsStore.getState().setSttAutoCommitMinChars(9);

    expect(getSttRoute?.()).toBeNull();
  });

  it('ignores session promptContext when only raw context is available', async () => {
    const settingsModule = await import('renderer/store/settings/useSettingsStore');
    const { useSettingsStore } = settingsModule;
    const module = await import(
      'renderer/application/runtime/bootstrap/interviewRuntime'
    );

    module.resetInterviewRuntimeForStories();
    replayViewState.selectedSession = {
      metadata: {
        interviewContext: {
          resume: { rawText: '旧会话简历内容' },
          jobDescription: { rawText: '旧会话岗位内容' },
          compactSummary: '仅用于详情展示的摘要',
          promptContext: '旧会话级模型上下文',
        },
      },
    };
    useSettingsStore.setState({
      interviewContextEnabled: true,
    });

    const runtime = module.getInterviewRuntime();
    const service = runtime.service as unknown as MockInterviewApplicationService;
    const getInterviewContext = service.options.getInterviewContext as
      | (() => { enabled: boolean; promptContext?: string })
      | undefined;

    expect(getInterviewContext).toBeTypeOf('function');
    expect(getInterviewContext?.()).toEqual({
      enabled: true,
      promptContext:
        '候选人简历原文：\n旧会话简历内容\n\n目标岗位原文：\n旧会话岗位内容',
    });
  });

  it('falls back to historical raw interview context when promptContext is absent', async () => {
    const settingsModule = await import('renderer/store/settings/useSettingsStore');
    const { useSettingsStore } = settingsModule;
    const module = await import(
      'renderer/application/runtime/bootstrap/interviewRuntime'
    );

    module.resetInterviewRuntimeForStories();
    replayViewState.selectedSession = {
      metadata: {
        // 历史会话上下文可能只有原文，没有结构字段和本地生成的 promptContext。
        interviewContext: {
          resume: { rawText: '旧会话简历内容' },
          jobDescription: { rawText: '旧会话岗位内容' },
        },
      },
    };
    useSettingsStore.setState({
      interviewContextEnabled: true,
    });

    const runtime = module.getInterviewRuntime();
    const service = runtime.service as unknown as MockInterviewApplicationService;
    const getInterviewContext = service.options.getInterviewContext as
      | (() => { enabled: boolean; promptContext?: string })
      | undefined;

    expect(getInterviewContext?.()).toEqual({
      enabled: true,
      promptContext:
        '候选人简历原文：\n旧会话简历内容\n\n目标岗位原文：\n旧会话岗位内容',
    });
  });
});

describe('knowledge base filtering by embedding provider', () => {
  it('filters out knowledge bases with mismatched embeddingProviderId', async () => {
    const settingsModule = await import('renderer/store/settings/useSettingsStore');
    const { useSettingsStore } = settingsModule;
    const module = await import(
      'renderer/application/runtime/bootstrap/interviewRuntime'
    );
    module.resetInterviewRuntimeForStories();

    const embeddingBinding = {
      bindingId: createCapabilityBindingId({
        domain: 'embedding',
        providerId: 'openai',
        serviceId: 'embedding',
        source: 'byok',
        secretsProfileId: 'test-account',
        credentialId: 'embedding-key',
        modelId: 'text-embedding-3-small',
      }),
      domain: 'embedding' as const,
      providerId: 'openai',
      serviceId: 'embedding',
      source: 'byok' as const,
      secretsProfileId: 'test-account',
      credentialId: 'embedding-key',
      modelId: 'text-embedding-3-small',
      validation: 'valid' as const,
    };

    useSettingsStore.setState(state => ({
      ...state,
      capabilityBindingsById: {
        ...state.capabilityBindingsById,
        [embeddingBinding.bindingId]: embeddingBinding,
      },
      capabilitySelectionByDomain: {
        ...state.capabilitySelectionByDomain,
        embedding: {
          domain: 'embedding',
          bindingId: embeddingBinding.bindingId,
          modelId: embeddingBinding.modelId,
        },
      },
      selectedModelByDomain: {
        ...state.selectedModelByDomain,
        embedding: { ...state.selectedModelByDomain.embedding, openai: 'text-embedding-3-small' },
      },
      knowledgeBases: [
        {
          id: 'kb-openai',
          name: 'OpenAI KB',
          source: 'interview',
          searchEnabled: true,
          embeddingProviderId: 'openai',
          embeddingModel: 'text-embedding-3-small',
          createdAt: 1,
          updatedAt: 1,
        },
        {
          id: 'kb-ollama',
          name: 'Ollama KB',
          source: 'interview',
          searchEnabled: true,
          embeddingProviderId: 'ollama',
          embeddingModel: 'nomic-embed-text',
          createdAt: 1,
          updatedAt: 1,
        },
        {
          id: 'kb-legacy',
          name: 'Legacy KB',
          source: 'interview',
          searchEnabled: true,
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    }));

    const runtime = module.getInterviewRuntime();
    const setMemoryConfigSpy = vi.spyOn(runtime.service, 'setMemoryConfig');

    // Trigger settings sync
    useSettingsStore.getState().setShortTermMemoryEnabled(true);

    // Find the last call to setMemoryConfig
    const lastCall = setMemoryConfigSpy.mock.calls[setMemoryConfigSpy.mock.calls.length - 1];
    const config = lastCall?.[0] as { knowledgeBaseIds?: string[] };

    // OpenAI KB should match, Ollama KB should be filtered, Legacy KB should pass
    expect(config.knowledgeBaseIds).toContain('kb-openai');
    expect(config.knowledgeBaseIds).not.toContain('kb-ollama');
    expect(config.knowledgeBaseIds).toContain('kb-legacy');
  });

  it('filters out knowledge bases with mismatched embeddingModel within same provider', async () => {
    const settingsModule = await import('renderer/store/settings/useSettingsStore');
    const { useSettingsStore } = settingsModule;
    const module = await import(
      'renderer/application/runtime/bootstrap/interviewRuntime'
    );
    module.resetInterviewRuntimeForStories();

    const embeddingBinding = {
      bindingId: createCapabilityBindingId({
        domain: 'embedding',
        providerId: 'ollama',
        serviceId: 'embedding',
        source: 'byok',
        secretsProfileId: 'test-account',
        credentialId: 'embedding-key',
        modelId: 'nomic-embed-text',
      }),
      domain: 'embedding' as const,
      providerId: 'ollama',
      serviceId: 'embedding',
      source: 'byok' as const,
      secretsProfileId: 'test-account',
      credentialId: 'embedding-key',
      modelId: 'nomic-embed-text',
      validation: 'valid' as const,
    };

    useSettingsStore.setState(state => ({
      ...state,
      capabilityBindingsById: {
        ...state.capabilityBindingsById,
        [embeddingBinding.bindingId]: embeddingBinding,
      },
      capabilitySelectionByDomain: {
        ...state.capabilitySelectionByDomain,
        embedding: {
          domain: 'embedding',
          bindingId: embeddingBinding.bindingId,
          modelId: embeddingBinding.modelId,
        },
      },
      selectedModelByDomain: {
        ...state.selectedModelByDomain,
        embedding: { ...state.selectedModelByDomain.embedding, ollama: 'nomic-embed-text' },
      },
      knowledgeBases: [
        {
          id: 'kb-nomic',
          name: 'Nomic KB',
          source: 'interview',
          searchEnabled: true,
          embeddingProviderId: 'ollama',
          embeddingModel: 'nomic-embed-text',
          createdAt: 1,
          updatedAt: 1,
        },
        {
          id: 'kb-mxbai',
          name: 'Mxbai KB',
          source: 'interview',
          searchEnabled: true,
          embeddingProviderId: 'ollama',
          embeddingModel: 'mxbai-embed-large',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    }));

    const runtime = module.getInterviewRuntime();
    const setMemoryConfigSpy = vi.spyOn(runtime.service, 'setMemoryConfig');

    useSettingsStore.getState().setShortTermMemoryCount(5);

    const lastCall = setMemoryConfigSpy.mock.calls[setMemoryConfigSpy.mock.calls.length - 1];
    const config = lastCall?.[0] as { knowledgeBaseIds?: string[] };

    expect(config.knowledgeBaseIds).toContain('kb-nomic');
    expect(config.knowledgeBaseIds).not.toContain('kb-mxbai');
  });
});
