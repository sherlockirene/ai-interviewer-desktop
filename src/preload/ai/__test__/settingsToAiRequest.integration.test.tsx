// 中文：在 jsdom 中验证设置卡片、全局设置 Store 与 Preload AI 执行链的真实接线。
// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createAiModelSelectHandler } from 'renderer/features/settings/hooks/core/mappers/useSettingScreenState.helpers';
import {
  resolveAiCapabilityRouteDecision,
  resolveSelectedByokCredentialBinding,
} from 'renderer/features/settings/hooks/core/orchestrator/settingsCore.capabilityRouteSelection';
import {
  afterEachCleanup,
  renderSection,
} from 'renderer/features/settings/ui/SettingsPage/__test__/SettingsProviderSection.fixtures';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { partializeSettingsSnapshot } from 'renderer/store/settings/settingsStorePersist';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { BYOK_SECRETS_IPC_CHANNELS } from 'shared/secrets/ipc';
import { SETTINGS_IPC_CHANNELS } from 'shared/settings/ipc';

import { createAiAPI } from './aiApiTestHarness';

let invokeMock: ReturnType<typeof vi.fn>;

vi.mock('electron', () => ({
  ipcRenderer: {
    invoke: (...args: unknown[]) => invokeMock(...args),
  },
}));

afterEachCleanup();

const PROFILE_ID = 'profile-work';
const KEY_A_ID = 'openai-key-a';
const KEY_B_ID = 'openai-key-b';
const DEEPSEEK_KEY_ID = 'deepseek-key-a';
const BASE_URL = 'https://api.openai.com/v1';
const DEEPSEEK_BASE_URL = 'https://api.deepseek.com/v1';

/** 中文：构造设置卡片和请求执行共同使用的已验证 BYOK AI Binding。 */
const createOpenAiBinding = (
  /** 中文：本次 Binding 要冻结的凭据标识。 */
  credentialId: string,
  /** 中文：本次 Binding 要冻结的模型标识。 */
  modelId: string
) =>
  createCapabilityBinding({
    /** 中文：本次选择属于通用 AI 能力域。 */
    domain: 'ai',
    /** 中文：本次选择使用 OpenAI Provider。 */
    providerId: 'openai',
    /** 中文：本次选择使用文本生成 Service。 */
    serviceId: 'llm',
    /** 中文：本次选择明确使用用户自己的 BYOK 凭据。 */
    source: 'byok',
    /** 中文：该凭据归属当前工作凭据档案。 */
    secretsProfileId: PROFILE_ID,
    /** 中文：该路由绑定一份确定的安全凭据，而非 Provider 默认凭据。 */
    credentialId,
    /** 中文：该路由冻结的模型由设置页模型选择器写入。 */
    modelId,
    /** 中文：两个凭据均模拟已验证可用。 */
    validation: 'valid',
  });

const selectChange = async (
  /** 中文：设置卡片中的受控选择框。 */
  element: HTMLSelectElement,
  /** 中文：本次模拟用户选择的选项值。 */
  value: string
) => {
  await act(async () => {
    element.value = value;
    element.dispatchEvent(new Event('change', { bubbles: true }));
  });
};

const prepareSettingsAndApi = (
  /** 中文：只在本进程拦截的本地 Provider 响应桩。 */
  fetchMock: ReturnType<typeof vi.fn>
) => {
  useSettingsStore.setState({
    ...DEFAULT_SETTINGS,
    byokActiveProfileId: PROFILE_ID,
    providerConfigs: {
      ...DEFAULT_SETTINGS.providerConfigs,
      openai: { baseUrl: BASE_URL, model: 'gpt-4o-mini' },
      deepseek: { baseUrl: DEEPSEEK_BASE_URL, model: 'deepseek-flash' },
    },
    providerSourceByDomain: {
      ...DEFAULT_SETTINGS.providerSourceByDomain,
      ai: {
        ...DEFAULT_SETTINGS.providerSourceByDomain.ai,
        openai: 'byok',
        deepseek: 'byok',
      },
    },
    selectedModelByDomain: {
      ...DEFAULT_SETTINGS.selectedModelByDomain,
      ai: {
        ...DEFAULT_SETTINGS.selectedModelByDomain.ai,
        openai: 'gpt-4o-mini',
        deepseek: 'deepseek-flash',
      },
    },
  });

  const settings = useSettingsStore.getState();
  const bindingA = createOpenAiBinding(KEY_A_ID, 'gpt-4o-mini');
  settings.setCapabilityModelCatalog(
    'ai',
    'openai',
    'byok',
    ['gpt-4o-mini', 'gpt-4.1'],
    { secretsProfileId: PROFILE_ID, credentialId: KEY_A_ID }
  );
  settings.setCapabilityModelCatalog(
    'ai',
    'openai',
    'byok',
    ['gpt-4o-mini', 'gpt-4.1'],
    { secretsProfileId: PROFILE_ID, credentialId: KEY_B_ID }
  );
  settings.setCapabilityModelCatalog(
    'ai',
    'deepseek',
    'byok',
    ['deepseek-flash', 'deepseek-v4-pro'],
    { secretsProfileId: PROFILE_ID, credentialId: DEEPSEEK_KEY_ID }
  );
  settings.setCapabilityRoute(bindingA);

  invokeMock = vi.fn(async (channel: string, ...args: unknown[]) => {
    if (channel === SETTINGS_IPC_CHANNELS.getItem) {
      return JSON.stringify({
        state: partializeSettingsSnapshot(useSettingsStore.getState()),
        version: 19,
      });
    }
    if (channel === BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential) {
      const [providerId, credentialId, fallbackBaseUrl, profileId] = args;
      if (
        providerId === 'openai' &&
        credentialId === KEY_B_ID &&
        profileId === PROFILE_ID
      ) {
        return { apiKey: 'integration-test-key-b', baseUrl: fallbackBaseUrl };
      }
      if (
        providerId === 'deepseek' &&
        credentialId === DEEPSEEK_KEY_ID &&
        profileId === PROFILE_ID
      ) {
        return {
          apiKey: 'integration-test-deepseek-key',
          baseUrl: DEEPSEEK_BASE_URL,
        };
      }
      return null;
    }
    return undefined;
  });

  vi.stubGlobal('fetch', fetchMock);
  return { api: createAiAPI() };
};

const renderSettingsAndChooseBinding = () => {
  const onAiProviderChange = vi.fn(
    /** 中文：Provider 卡片将用户点击的 Provider ID 交给统一路由策略。 */
    (providerId: string) => {
      const settings = useSettingsStore.getState();
      const currentSelection = settings.capabilitySelectionByDomain.ai;
      const currentBinding = currentSelection
        ? settings.capabilityBindingsById[currentSelection.bindingId]
        : undefined;
      const decision = resolveAiCapabilityRouteDecision({
        /** 中文：Provider 卡片选择策略直接读取当前唯一设置快照。 */
        settings,
        /** 中文：Provider 身份来自用户点击的卡片。 */
        providerId: providerId as 'openai' | 'deepseek',
        /** 中文：活动 Provider/source 用于区分切换与重复点击。 */
        activeProvider: currentBinding?.providerId ?? null,
        activeSource: currentBinding?.source ?? null,
        /** 中文：DeepSeek 路由使用对应卡片当前选中的凭据。 */
        credentialId:
          providerId === 'deepseek' ? DEEPSEEK_KEY_ID : KEY_A_ID,
        /** 中文：同一安全档案内的凭据身份随路由一起冻结。 */
        secretsProfileId: PROFILE_ID,
      });
      if (decision.kind === 'select') {
        settings.setCapabilityRoute(decision.binding);
      }
    }
  );
  const { container, onAiByokKeySelect, onAiModelChange } = renderSection({
    textAvailableProviders: ['openai', 'deepseek'],
    activeAiProvider: 'openai',
    aiProviderOrigins: {
      openai: 'byok',
      deepseek: 'byok',
      claude: null,
      aliyun: null,
      ollama: null,
    },
    aiProviderSourceCapabilities: {
      openai: { byok: true, server: false },
      deepseek: { byok: true, server: false },
      claude: { byok: false, server: false },
      aliyun: { byok: false, server: false },
      ollama: { byok: false, server: false },
    },
    aiModelOptions: {
      openai: ['gpt-4o-mini', 'gpt-4.1'],
      deepseek: ['deepseek-flash', 'deepseek-v4-pro'],
      claude: [],
      aliyun: [],
      ollama: [],
    },
    aiSelectedModels: {
      openai: 'gpt-4o-mini',
      deepseek: 'deepseek-flash',
      claude: '',
      aliyun: '',
      ollama: '',
    },
    byokCredentialSummariesByProvider: {
      openai: [
        {
          credentialId: KEY_A_ID,
          label: '凭据 A',
          displayMask: '****A',
          createdAt: 1,
          updatedAt: 1,
          lastVerifiedAt: 1,
        },
        {
          credentialId: KEY_B_ID,
          label: '凭据 B',
          displayMask: '****B',
          createdAt: 2,
          updatedAt: 2,
          lastVerifiedAt: 2,
        },
      ],
      deepseek: [
        {
          credentialId: DEEPSEEK_KEY_ID,
          label: 'DeepSeek 凭据',
          displayMask: '****D',
          createdAt: 3,
          updatedAt: 3,
          lastVerifiedAt: 3,
        },
      ],
      claude: [],
      aliyun: [],
      ollama: [],
    },
    aiByokSelectedKeyIds: {
      openai: KEY_A_ID,
      deepseek: DEEPSEEK_KEY_ID,
      claude: '',
      aliyun: '',
      ollama: '',
    },
    byokActiveProfileId: PROFILE_ID,
    onAiProviderChange,
  });

  onAiByokKeySelect.mockImplementation(
    (
      /** 中文：当前选择事件来自卡片上被点击的 Provider。 */
      providerId: string,
      /** 中文：当前选择事件携带用户明确选中的凭据 ID。 */
      credentialId: string
    ) => {
      const settings = useSettingsStore.getState();
      const targetBinding = resolveSelectedByokCredentialBinding({
        /** 中文：读取设置页唯一真相源中的当前正式路由。 */
        settings,
        /** 中文：本集成测试模拟用户切换 LLM 凭据。 */
        domain: 'ai',
        /** 中文：由设置卡片事件传入的 Provider。 */
        providerId,
        /** 中文：由设置卡片事件传入的目标凭据 ID。 */
        credentialId,
        /** 中文：正式路由必须冻结当前安全凭据档案。 */
        activeProfileId: settings.byokActiveProfileId,
        /** 中文：安全摘要表明目标凭据已在保存时通过验证。 */
        credentialVerifiedWhenSaved:
          credentialId === KEY_B_ID || credentialId === DEEPSEEK_KEY_ID,
      });
      if (targetBinding) {
        settings.setCapabilityRoute(targetBinding);
      }
    }
  );
  onAiModelChange.mockImplementation(
    createAiModelSelectHandler({
      setAiModelByProvider: (providerId, modelId) =>
        useSettingsStore
          .getState()
          .setProviderRuntimeConfigField(providerId, 'model', modelId),
      setProviderModelErrorCode: () => undefined,
      validateModelByProvider: {},
    })
  );

  return { container, onAiProviderChange };
};

/** 使用正式卡片的自定义选择器，不依赖旧版原生 select。 */
const chooseCardOption = async (card: Element, field: 'model' | 'credential', value: string) => {
  const trigger = field === 'model'
    ? card.querySelector<HTMLButtonElement>('[data-testid="provider-model-trigger"]')
    : card.querySelector<HTMLButtonElement>('[data-field-id="credential"] button[aria-haspopup="listbox"]');
  if (!trigger) throw new Error(`${field} trigger not found`);
  await act(async () => trigger.click());
  const option = field === 'model'
    ? card.querySelector<HTMLButtonElement>(`[data-provider-model-option="${value}"]`)
    : card.querySelector<HTMLButtonElement>(`[data-device-option="${value}"]`);
  if (!option) throw new Error(`${field} option not found: ${value}`);
  await act(async () => option.click());
};

afterEach(() => {
  useSettingsStore.setState({ ...DEFAULT_SETTINGS });
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Settings UI → frozen AI request route integration', () => {
  it('sends through the exact BYOK credential and model selected in Settings', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: 'chatcmpl-settings-route-test',
          object: 'chat.completion',
          model: 'gpt-4.1',
          choices: [
            {
              index: 0,
              message: {
                role: 'assistant',
                content:
                  '{"summary":"测试回答","keyPoints":["路由正确"],"explanation":"本地 mock"}',
              },
              finish_reason: 'stop',
            },
          ],
          usage: { prompt_tokens: 8, completion_tokens: 6, total_tokens: 14 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    );
    const { api } = prepareSettingsAndApi(fetchMock);
    const { container } = renderSettingsAndChooseBinding();
    const providerCard = container.querySelector('[data-provider-id="openai"]');
    if (!providerCard) throw new Error('OpenAI provider card not found');
    await chooseCardOption(providerCard, 'credential', KEY_B_ID);
    await chooseCardOption(providerCard, 'model', 'gpt-4.1');

    const storedSettings = useSettingsStore.getState();
    const selection = storedSettings.capabilitySelectionByDomain.ai;
    const selectedBinding = selection
      ? storedSettings.capabilityBindingsById[selection.bindingId]
      : undefined;
    expect(selectedBinding).toMatchObject({
      providerId: 'openai',
      source: 'byok',
      secretsProfileId: PROFILE_ID,
      credentialId: KEY_B_ID,
      modelId: 'gpt-4.1',
    });

    await api.executeAiTask('验证设置页冻结的 AI 路由');

    expect(invokeMock).toHaveBeenCalledWith(
      BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential,
      'openai',
      KEY_B_ID,
      BASE_URL,
      PROFILE_ID
    );
    expect(fetchMock).toHaveBeenCalledOnce();
    const [requestUrl, requestInit] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(requestUrl).toBe(`${BASE_URL}/chat/completions`);
    expect(new Headers(requestInit.headers).get('authorization')).toBe(
      'Bearer integration-test-key-b'
    );
    expect(JSON.parse(String(requestInit.body))).toMatchObject({
      model: 'gpt-4.1',
    });
  });

  it('用户切换到 DeepSeek 卡片、凭据和模型后，请求使用新冻结路由', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: 'deepseek-settings-route-test',
          object: 'chat.completion',
          model: 'deepseek-v4-pro',
          choices: [
            {
              index: 0,
              message: { role: 'assistant', content: 'DeepSeek 路由正确' },
              finish_reason: 'stop',
            },
          ],
          usage: { prompt_tokens: 5, completion_tokens: 4, total_tokens: 9 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    );
    const { api } = prepareSettingsAndApi(fetchMock);
    const { container, onAiProviderChange } = renderSettingsAndChooseBinding();
    const deepseekCard = container.querySelector(
      '[data-provider-id="deepseek"]'
    );
    if (!deepseekCard) throw new Error('DeepSeek provider card not found');

    await act(async () => {
      deepseekCard.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });
    await chooseCardOption(deepseekCard, 'model', 'deepseek-v4-pro');

    const settings = useSettingsStore.getState();
    const selection = settings.capabilitySelectionByDomain.ai;
    const selectedBinding = selection
      ? settings.capabilityBindingsById[selection.bindingId]
      : undefined;
    expect(selectedBinding).toMatchObject({
      providerId: 'deepseek',
      source: 'byok',
      secretsProfileId: PROFILE_ID,
      credentialId: DEEPSEEK_KEY_ID,
      modelId: 'deepseek-v4-pro',
    });
    expect(onAiProviderChange).toHaveBeenCalledWith('deepseek');

    await api.executeAiTask('发送到设置页刚刚选择的 DeepSeek 路由');

    expect(invokeMock).toHaveBeenCalledWith(
      BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential,
      'deepseek',
      DEEPSEEK_KEY_ID,
      DEEPSEEK_BASE_URL,
      PROFILE_ID
    );
    expect(fetchMock).toHaveBeenCalledOnce();
    const [requestUrl, requestInit] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(requestUrl).toBe(`${DEEPSEEK_BASE_URL}/chat/completions`);
    expect(new Headers(requestInit.headers).get('authorization')).toBe(
      'Bearer integration-test-deepseek-key'
    );
    expect(JSON.parse(String(requestInit.body))).toMatchObject({
      model: 'deepseek-v4-pro',
    });
  });

  it('keeps the selected BYOK route after a provider request fails', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          error: {
            message: 'mock provider failure',
            type: 'invalid_request_error',
            code: 'mock_failure',
          },
        }),
        { status: 401, headers: { 'content-type': 'application/json' } }
      )
    );
    const { api } = prepareSettingsAndApi(fetchMock);
    const { container } = renderSettingsAndChooseBinding();
    const providerCard = container.querySelector('[data-provider-id="openai"]');
    if (!providerCard) throw new Error('OpenAI provider card not found');
    await chooseCardOption(providerCard, 'credential', KEY_B_ID);
    await chooseCardOption(providerCard, 'model', 'gpt-4.1');
    await expect(api.executeAiTask('触发本地 mock 失败')).rejects.toBeTruthy();

    const settingsAfterFailure = useSettingsStore.getState();
    const selection = settingsAfterFailure.capabilitySelectionByDomain.ai;
    const selectedBinding = selection
      ? settingsAfterFailure.capabilityBindingsById[selection.bindingId]
      : undefined;
    expect(selectedBinding).toMatchObject({
      providerId: 'openai',
      source: 'byok',
      secretsProfileId: PROFILE_ID,
      credentialId: KEY_B_ID,
      modelId: 'gpt-4.1',
    });
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(invokeMock).toHaveBeenCalledWith(
      BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential,
      'openai',
      KEY_B_ID,
      BASE_URL,
      PROFILE_ID
    );
  });
});
