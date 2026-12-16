// Unit tests for renderer runtime helper utilities.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCapabilityBindingId } from 'shared/capabilities/capabilitySelection';

const createPreloadInterviewFacadeMock = vi.fn();

vi.mock('renderer/facade/preload/PreloadInterviewFacade', () => ({
  createPreloadInterviewFacade: (
    options?: Record<string, unknown>
  ) => createPreloadInterviewFacadeMock(options),
}));

describe('runtimeHelpers', () => {
  beforeEach(() => {
    vi.stubGlobal('window', {
      App: {
        capabilities: {
          /** 中文：模拟 preload 注册的 STT Service 能力目录。 */
          getSnapshot: () => ({
            providersByDomain: {
              ai: [],
              embedding: [],
              ocr: [],
            },
            sttServiceKeys: [
              'openai:openai-window',
              'macos:macos-native',
            ],
          }),
        },
      },
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it('reads logger from window App bridge', async () => {
    const logger = {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };
    vi.stubGlobal('window', {
      App: {
        logger,
      },
    });

    const { getWindowLogger } = await import('../factories/runtimeHelpers');

    expect(getWindowLogger()).toBe(logger);
  });

  it('returns undefined logger when window is unavailable', async () => {
    vi.stubGlobal('window', undefined);
    const { getWindowLogger } = await import('../factories/runtimeHelpers');

    expect(getWindowLogger()).toBeUndefined();
  });

  it('reads device and route snapshots from settings store', async () => {
    const settingsModule = await import('renderer/store/settings/useSettingsStore');
    const { useSettingsStore } = settingsModule;
    const bindingId = createCapabilityBindingId({
      domain: 'stt',
      providerId: 'openai',
      serviceId: 'openai-window',
      source: 'byok',
      secretsProfileId: 'runtime-test-profile',
      credentialId: 'runtime-test-key',
    });
    useSettingsStore.setState(state => ({
      ...state,
      selectedAudioDeviceId: 'device-123',
      sttProvider: 'macos',
      providerSourceByDomain: {
        ...state.providerSourceByDomain,
        stt: {
          ...state.providerSourceByDomain.stt,
          openai: 'byok',
        },
      },
      /** 中文：正式选择快照冻结当前 STT 的 Provider、Service 和来源。 */
      capabilityBindingsById: {
        ...state.capabilityBindingsById,
        [bindingId]: {
          bindingId,
          domain: 'stt',
          providerId: 'openai',
          serviceId: 'openai-window',
          source: 'byok',
          secretsProfileId: 'runtime-test-profile',
          credentialId: 'runtime-test-key',
          validation: 'valid',
        },
      },
      capabilitySelectionByDomain: {
        ...state.capabilitySelectionByDomain,
        stt: { domain: 'stt', bindingId },
      },
    }));

    const {
      getSelectedDeviceIdSnapshot,
      getSelectedSttRouteSnapshot,
    } = await import('../factories/runtimeHelpers');

    expect(getSelectedDeviceIdSnapshot()).toBe('device-123');
    expect(getSelectedSttRouteSnapshot()).toMatchObject({
      providerId: 'openai',
      source: 'byok',
    });
  });

  it('把业务提出的 Service 执行形态要求透传到设置路由解析器', async () => {
    const settingsModule = await import('renderer/store/settings/useSettingsStore');
    const { useSettingsStore } = settingsModule;
    const bindingId = createCapabilityBindingId({
      domain: 'stt',
      providerId: 'openai',
      serviceId: 'openai-window',
      source: 'byok',
      secretsProfileId: 'runtime-test-profile',
      credentialId: 'runtime-test-key',
    });
    useSettingsStore.setState(state => ({
      ...state,
      providerSourceByDomain: {
        ...state.providerSourceByDomain,
        stt: {
          ...state.providerSourceByDomain.stt,
          openai: 'byok',
        },
      },
      /** 中文：业务意图只能校验正式冻结的 Service，不能替换用户选择。 */
      capabilityBindingsById: {
        ...state.capabilityBindingsById,
        [bindingId]: {
          bindingId,
          domain: 'stt',
          providerId: 'openai',
          serviceId: 'openai-window',
          source: 'byok',
          secretsProfileId: 'runtime-test-profile',
          credentialId: 'runtime-test-key',
          validation: 'valid',
        },
      },
      capabilitySelectionByDomain: {
        ...state.capabilitySelectionByDomain,
        stt: { domain: 'stt', bindingId },
      },
    }));

    const { getSelectedSttRouteSnapshot } = await import(
      '../factories/runtimeHelpers'
    );
    const route = getSelectedSttRouteSnapshot({
      /** 中文：测试业务明确要求云端长连接 Service。 */
      executionKind: 'streaming',
    });

    // 中文：当前 OpenAI 只注册 unary，传入 streaming 要求后不应返回错误形态的路由。
    expect(route).toBeNull();
  });

  it('把当前 Provider 的设置配置作为不透明 route 配置快照传递', async () => {
    const settingsModule = await import('renderer/store/settings/useSettingsStore');
    const { useSettingsStore } = settingsModule;
    const bindingId = createCapabilityBindingId({
      domain: 'stt',
      providerId: 'openai',
      serviceId: 'openai-window',
      source: 'byok',
      secretsProfileId: 'runtime-test-profile',
      credentialId: 'runtime-test-key',
    });
    useSettingsStore.setState(state => ({
      ...state,
      providerSourceByDomain: {
        ...state.providerSourceByDomain,
        stt: {
          ...state.providerSourceByDomain.stt,
          openai: 'byok',
        },
      },
      providerConfigs: {
        ...state.providerConfigs,
        openai: {
          apiKey: 'stt-settings-key',
          baseUrl: 'https://stt.example/v1',
          model: 'ignored-model-copy',
        },
      },
      /** 中文：配置快照通过正式 Binding 关联的凭据档案传递。 */
      capabilityBindingsById: {
        ...state.capabilityBindingsById,
        [bindingId]: {
          bindingId,
          domain: 'stt',
          providerId: 'openai',
          serviceId: 'openai-window',
          source: 'byok',
          secretsProfileId: 'runtime-test-profile',
          credentialId: 'runtime-test-key',
          validation: 'valid',
        },
      },
      capabilitySelectionByDomain: {
        ...state.capabilitySelectionByDomain,
        stt: { domain: 'stt', bindingId },
      },
    }));

    const { getSelectedSttRouteSnapshot } = await import(
      '../factories/runtimeHelpers'
    );

    expect(getSelectedSttRouteSnapshot()).toMatchObject({
      providerId: 'openai',
      providerConfig: {
        apiKey: 'stt-settings-key',
        baseUrl: 'https://stt.example/v1',
      },
    });
    expect(getSelectedSttRouteSnapshot()?.providerConfig).not.toHaveProperty(
      'model'
    );
  });

  it('delegates interview facade creation with runtime selectors', async () => {
    const settingsModule = await import('renderer/store/settings/useSettingsStore');
    const { useSettingsStore } = settingsModule;
    useSettingsStore.setState(state => ({
      ...state,
      selectedAudioDeviceId: 'device-runtime',
      sttProvider: 'openai',
    }));

    const facadeResult = { marker: 'interview-facade' };
    createPreloadInterviewFacadeMock.mockReturnValueOnce(facadeResult);

    const { createRuntimeInterviewFacade } = await import('../factories/runtimeHelpers');
    const result = createRuntimeInterviewFacade();

    expect(result).toBe(facadeResult);
    expect(createPreloadInterviewFacadeMock).toHaveBeenCalledTimes(1);

    const callArg = createPreloadInterviewFacadeMock.mock.calls[0]?.[0] as
      | {
          getSelectedDeviceId?: () => string | null;
        }
      | undefined;

    expect(callArg?.getSelectedDeviceId?.()).toBe('device-runtime');
    expect(callArg).not.toHaveProperty('getSelectedSttProvider');
    // 中文：Provider/source 路由由上层 Runtime 交给业务边界，Facade 不读取设置。
    expect(callArg).not.toHaveProperty('getSelectedSttRoute');
  });

  it('does not fallback to deprecated STT Provider preferences when formal Selection is missing', async () => {
    const settingsModule = await import('renderer/store/settings/useSettingsStore');
    const { useSettingsStore } = settingsModule;
    useSettingsStore.setState(state => ({
      ...state,
      sttProvider: 'openai',
      /** 中文：正式选择被清除时，Provider 偏好不能重新激活路由。 */
      capabilitySelectionByDomain: {
        ...state.capabilitySelectionByDomain,
        stt: undefined,
      },
    }));

    const { getSelectedSttRouteSnapshot } = await import(
      '../factories/runtimeHelpers'
    );

    expect(getSelectedSttRouteSnapshot()).toBeNull();
  });

  it('creates runtime auth facade instance', async () => {
    const { PreloadAuthFacade } = await import('renderer/facade/domain/AuthFacade');
    const { createRuntimeAuthFacade } = await import('../factories/runtimeHelpers');

    expect(createRuntimeAuthFacade()).toBeInstanceOf(PreloadAuthFacade);
  });

  it('creates runtime client config facade instance', async () => {
    const { PreloadClientConfigFacade } = await import(
      'renderer/facade/preload/PreloadClientConfigFacade'
    );
    const { createRuntimeClientConfigFacade } = await import(
      '../factories/runtimeHelpers'
    );

    expect(createRuntimeClientConfigFacade()).toBeInstanceOf(
      PreloadClientConfigFacade
    );
  });
});
