// @vitest-environment jsdom
// 中文：真实设置同步、凭据摘要、模型投影和卡片验证首次安装的选择闭环。
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { createEmbeddingHandlers } from '../../mappers/useSettingScreenState.helpers';
import { useSettingCoreByokSync } from '../settingsCore.byokSync';
import { buildCoreOrchestrationInput } from '../settingsCore.orchestrationInput';
import { buildSettingScreenDerived } from '../useSettingScreenStateDerived';
import { resolveEmbeddingCapabilityRouteDecision } from '../settingsCore.capabilityRouteSelection';
import { EmbeddingProviderCard } from 'renderer/features/settings/ui/SettingsPage/sections/provider/ui/cards/EmbeddingProviderCard';
import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import type { EmbeddingProviderId } from 'renderer/store/settings/useSettingsStore';
import type { ByokProfileProviderSnapshot } from 'shared/secrets/types';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { resolveEmbeddingExecutionRoute } from 'renderer/application/runtime/factories/embeddingCapabilityRoute';

/** 中文：模拟安全仓库返回的非敏感凭据摘要，不替换设置选择逻辑。 */
let snapshots: ByokProfileProviderSnapshot[];
let root: ReturnType<typeof createRoot>;
let container: HTMLDivElement;
let providerId: EmbeddingProviderId;
let refreshNonce: number;
const MODEL = 'embeddinggemma:latest';
const KEY = 'new-credential';

const Host = () => {
  const settings = useSettingsStore();
  const sync = useSettingCoreByokSync({
    persistedActiveProfileId: settings.byokActiveProfileId,
    onPersistActiveProfileIdChange: settings.setByokActiveProfileId,
    byokKeysRefreshNonce: refreshNonce,
    onByokKeysRefresh: () => undefined,
    availableProvidersByDomain: settings.availableProvidersByDomain as never,
    serverManagedProvidersByDomain:
      settings.serverManagedProvidersByDomain as never,
    embeddingProvider: null,
    aiProviderSourceByDomain: settings.providerSourceByDomain.ai,
    embeddingProviderSourceByDomain: settings.providerSourceByDomain.embedding,
    setDomainAvailableProviders: settings.setDomainAvailableProviders,
    setEmbeddingModel: settings.setEmbeddingModel,
    setCapabilityRoute: settings.setCapabilityRoute,
    providerValidation: {
      aiProviderSourceCapabilities: {},
      onAvailableProviderRemove: () => undefined,
    },
  });
  const credentialId =
    sync.byokKeysSummary.selectedKeyIdByEmbeddingProvider[providerId];
  const selection = settings.capabilitySelectionByDomain.embedding;
  const binding = selection
    ? settings.capabilityBindingsById[selection.bindingId]
    : undefined;
  const assembled = buildCoreOrchestrationInput({
    ...settings,
    providerValidation: { providerState: {}, validateOllamaModel: vi.fn() },
    activeAiProvider: null,
    activeAiSource: null,
    activeAiModel: '',
    activeEmbeddingProvider: binding?.providerId ?? null,
    activeEmbeddingSource: binding?.source ?? null,
    activeEmbeddingCredential: binding?.credentialId
      ? {
          secretsProfileId: binding.secretsProfileId,
          credentialId: binding.credentialId,
        }
      : null,
    embeddingCredentialByProvider: {
      [providerId]: { secretsProfileId: 'default', credentialId },
    },
    currentModels: { openai: '', claude: '', ollama: '' },
    knowledgeBases: [],
  } as never);
  const derived = buildSettingScreenDerived(assembled.derivedInput);
  const handlers = createEmbeddingHandlers({
    embeddingAvailableProviders: settings.availableProvidersByDomain
      .embedding as EmbeddingProviderId[],
    embeddingProvider: (binding?.providerId as EmbeddingProviderId) ?? null,
    selectedEmbeddingModels: derived.embeddingSelectedModels,
    setEmbeddingCapabilityRoute: (target, modelId) => {
      const route = resolveEmbeddingCapabilityRouteDecision({
        settings: useSettingsStore.getState(),
        providerId: target,
        modelId,
        credentialId,
      });
      if (route.kind === 'unavailable') return false;
      settings.setCapabilityRoute(route.binding);
      return true;
    },
    setEmbeddingModel: settings.setEmbeddingModel,
    setDomainSelectedModel: settings.setDomainSelectedModel,
    // 中文：错误提示由页面局部状态接收，不属于全局设置动作。
    setEmbeddingModelErrorCode: vi.fn(),
    validateModelByProvider: {},
  });
  return (
    <EmbeddingProviderCard
      providerId={providerId}
      text={SETTINGS_PAGE_TEXT.providerSettings.available}
      availableCardBase=""
      availableCardSelected=""
      source={
        settings.providerSourceByDomain.embedding[providerId] === 'server'
          ? 'server'
          : 'byok'
      }
      sourceCapabilities={{ byok: true, server: false }}
      isSelected={binding?.providerId === providerId}
      modelOptions={derived.embeddingModelOptions[providerId]}
      selectedModel={derived.embeddingSelectedModels[providerId]}
      byokKeySummaries={sync.byokKeysSummary.summaries[providerId] ?? []}
      selectedByokKeyId={credentialId ?? ''}
      selectedByokSecretsProfileId="default"
      lastValidatedAt={null}
      errorCode={null}
      onSourceChange={() => undefined}
      onByokKeyCopy={() => undefined}
      onByokKeyDelete={() => undefined}
      onRemove={() => undefined}
      onByokKeySelect={(target, key) =>
        sync.byokKeysSummary.setSelectedKeyId(target, key, 'embedding')
      }
      onModelChange={handlers.handleEmbeddingModelSelect}
      onSelect={handlers.handleEmbeddingProviderSelect}
    />
  );
};

/** 中文：刷新真实摘要 Hook；与添加成功后的 refreshNonce 更新一致。 */
const refresh = async () => {
  await act(async () => {
    root.render(<Host />);
  });
};
const publishCredential = async (models = [MODEL]) => {
  snapshots = [
    ...snapshots.filter(snapshot => snapshot.providerId !== providerId),
    {
      providerId,
      lastUsedCredentialId: KEY,
      credentialSummaries: [
        {
          credentialId: KEY,
          displayMask: '****',
          createdAt: 1,
          updatedAt: 1,
          lastVerifiedAt: 1,
        },
      ],
    },
  ];
  await act(async () => {
    useSettingsStore
      .getState()
      .setCapabilityModelCatalog('embedding', providerId, 'byok', models, {
        secretsProfileId: 'default',
        credentialId: KEY,
      });
    refreshNonce++;
    root.render(<Host />);
  });
};

beforeEach(() => {
  snapshots = [];
  providerId = 'ollama';
  refreshNonce = 0;
  useSettingsStore.setState({
    ...DEFAULT_SETTINGS,
    providerSourceByDomain: {
      ...DEFAULT_SETTINGS.providerSourceByDomain,
      embedding: {},
    },
  });
  vi.stubGlobal('App', undefined);
  window.App = {
    byokSecrets: {
      listProfiles: vi.fn(async () => ['default']),
      listProfileProviderSnapshots: vi.fn(async () => snapshots),
      setLastUsedCredentialId: vi.fn(async () => undefined),
    },
  } as never;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  useSettingsStore.setState({ ...DEFAULT_SETTINGS });
  vi.unstubAllGlobals();
});

describe('首次添加 Embedding BYOK', () => {
  it.each(['ollama', 'openai', 'aliyun'] as const)(
    '%s 首次添加后模型可见且自动提交正式选择',
    async target => {
      providerId = target;
      await refresh();
      await publishCredential();
      const trigger = container.querySelector<HTMLButtonElement>('[data-testid="provider-model-trigger"]')!;
      expect(trigger.disabled).toBe(false);
      act(() => trigger.click());
      expect(container.querySelector('[data-provider-model-option="' + MODEL + '"]')?.getAttribute('aria-selected')).toBe('true');
      act(() => trigger.click());
      expect(
        useSettingsStore.getState().providerSourceByDomain.embedding[target]
      ).toBe('byok');
      const button = container.querySelector<HTMLElement>(
        'article[data-card-id]'
      )!;
      expect(button.tabIndex).toBe(0);
      expect(button.getAttribute('data-selected')).toBe('true');
      const state = useSettingsStore.getState();
      const selection = state.capabilitySelectionByDomain.embedding!;
      expect(state.capabilityBindingsById[selection.bindingId]).toMatchObject({
        providerId: target,
        source: 'byok',
        credentialId: KEY,
        secretsProfileId: 'default',
        modelId: MODEL,
      });
      // 中文：执行边界必须读取设置初始化提交的正式选择，而非自行补选 Provider 或凭据。
      const resolution = resolveEmbeddingExecutionRoute({
        capabilitySelection: selection,
        capabilityBinding: state.capabilityBindingsById[selection.bindingId],
        runtimeAvailableProviders: [target],
        providerBaseUrl: 'http://localhost:11434',
        ollamaServerBaseUrl: '',
        serverManagedProviders: '',
        availableModels: [MODEL],
      });
      expect(resolution.status).toBe('available');
      if (resolution.status !== 'available')
        throw new Error('Embedding route unavailable');
      expect(resolution.route).toMatchObject({
        providerId: target,
        source: 'byok',
        model: MODEL,
        credentialId: KEY,
        secretsProfileId: 'default',
      });
      await refresh();
      expect(
        container
          .querySelector('article[data-card-id]')
          ?.getAttribute('data-selected')
      ).toBe('true');
    }
  );

  it('目录异步到达后补齐模型，不要求切换档案', async () => {
    await refresh();
    await publishCredential([]);
    expect(
      container.querySelector<HTMLButtonElement>(
        '[data-testid="provider-model-trigger"]'
      )!.disabled
    ).toBe(true);
    expect(
      useSettingsStore.getState().capabilitySelectionByDomain.embedding
    ).toBeUndefined();
    await act(async () => {
      useSettingsStore
        .getState()
        .setCapabilityModelCatalog('embedding', providerId, 'byok', [MODEL], {
          secretsProfileId: 'default',
          credentialId: KEY,
        });
    });
    expect(
      container.querySelector<HTMLButtonElement>(
        '[data-testid="provider-model-trigger"]'
      )!.textContent
    ).toContain(MODEL);
    expect(
      container
        .querySelector('article[data-card-id]')
        ?.getAttribute('data-selected')
    ).toBe('true');
  });

  it('添加 BYOK 不改写已有 Server 路由和模型', async () => {
    useSettingsStore.setState({
      serverManagedProvidersByDomain: {
        ...DEFAULT_SETTINGS.serverManagedProvidersByDomain,
        embedding: ['ollama'],
      },
      availableProvidersByDomain: {
        ...DEFAULT_SETTINGS.availableProvidersByDomain,
        embedding: ['ollama'],
      },
    });
    const state = useSettingsStore.getState();
    const binding = createCapabilityBinding({
      domain: 'embedding',
      providerId: 'ollama',
      serviceId: 'embedding',
      source: 'server',
      modelId: 'server-model',
      validation: 'valid',
    });
    state.setCapabilityModelCatalog('embedding', 'ollama', 'server', [
      'server-model',
    ]);
    state.setCapabilityRoute(binding);
    await refresh();
    await publishCredential();
    expect(
      useSettingsStore.getState().capabilitySelectionByDomain.embedding
        ?.bindingId
    ).toBe(binding.bindingId);
    expect(
      useSettingsStore.getState().providerSourceByDomain.embedding.ollama
    ).toBe('server');
    expect(
      useSettingsStore.getState().selectedModelByDomain.embedding.ollama
    ).toBe('server-model');
  });

  it('使用精确凭据目录，保留已有模型而不选其他凭据的第一个模型', async () => {
    const state = useSettingsStore.getState();
    state.setDomainSelectedModel('embedding', providerId, MODEL);
    state.setCapabilityModelCatalog(
      'embedding',
      providerId,
      'byok',
      ['other-model'],
      {
        secretsProfileId: 'default',
        credentialId: 'other-credential',
      }
    );
    await refresh();
    await publishCredential(['first-model', MODEL]);
    const select = container.querySelector<HTMLButtonElement>(
      '[data-testid="provider-model-trigger"]'
    )!;
    act(() => select.click());
    const options = [...container.querySelectorAll('[data-provider-model-option]')];
    const ids = options.map(option => option.getAttribute('data-provider-model-option'));
    expect(ids).toEqual(expect.arrayContaining(['first-model', MODEL]));
    expect(ids).not.toContain('other-model');
    expect(options.find(option => option.getAttribute('aria-selected') === 'true')?.getAttribute('data-provider-model-option')).toBe(MODEL);
    const stateAfter = useSettingsStore.getState();
    const selection = stateAfter.capabilitySelectionByDomain.embedding;
    expect(selection).toBeDefined();
    expect(
      stateAfter.capabilityBindingsById[selection!.bindingId].modelId
    ).toBe(MODEL);
  });

  it('记忆模型不在当前目录时不自动提交或偷偷换模型', async () => {
    useSettingsStore
      .getState()
      .setDomainSelectedModel('embedding', providerId, 'remembered-model');
    await refresh();
    await publishCredential();
    expect(
      useSettingsStore.getState().capabilitySelectionByDomain.embedding
    ).toBeUndefined();
    expect(
      useSettingsStore.getState().selectedModelByDomain.embedding[providerId]
    ).toBe('remembered-model');
  });

  it('添加另一家 BYOK 不切换已有正式 BYOK 选择', async () => {
    useSettingsStore
      .getState()
      .setDomainAvailableProviders('embedding', ['openai']);
    const state = useSettingsStore.getState();
    state.setCapabilityModelCatalog(
      'embedding',
      'openai',
      'byok',
      ['saved-model'],
      {
        secretsProfileId: 'default',
        credentialId: 'saved-credential',
      }
    );
    const binding = createCapabilityBinding({
      domain: 'embedding',
      providerId: 'openai',
      serviceId: 'embedding',
      source: 'byok',
      secretsProfileId: 'default',
      credentialId: 'saved-credential',
      modelId: 'saved-model',
      validation: 'valid',
    });
    state.setCapabilityRoute(binding);
    expect(
      useSettingsStore.getState().capabilitySelectionByDomain.embedding
        ?.bindingId
    ).toBe(binding.bindingId);
    snapshots = [
      {
        providerId: 'openai',
        lastUsedCredentialId: 'saved-credential',
        credentialSummaries: [
          {
            credentialId: 'saved-credential',
            displayMask: '****',
            createdAt: 1,
            updatedAt: 1,
            lastVerifiedAt: 1,
          },
        ],
      },
    ];
    await refresh();
    await publishCredential();
    expect(
      useSettingsStore.getState().capabilitySelectionByDomain.embedding
        ?.bindingId
    ).toBe(binding.bindingId);
  });
});
