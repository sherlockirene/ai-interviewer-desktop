// 中文：真实选择处理器、Store 与设置页通知宿主的安全预览；不访问服务或密钥。
import { useEffect } from 'react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import {
  publishModelCatalogProbe,
  resolveSelectionFailureHealth,
} from 'renderer/application/domain/providers/providerHealthState';
import {
  getNotificationRuntime,
  reportCapabilitySelectionFailure,
  resetNotificationRuntimeForStories,
} from 'renderer/application/runtime/bootstrap/notificationRuntime';
import { createEmbeddingHandlers } from 'renderer/features/settings/hooks/core/mappers/useSettingScreenState.helpers';
import { resolveEmbeddingCapabilityRouteDecision } from 'renderer/features/settings/hooks/core/orchestrator/settingsCore.capabilityRouteSelection';
import { SettingsNotificationControl } from 'renderer/features/settings/ui/SettingsNotificationControl';
import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { RemoteCapabilityProviderCard } from '../RemoteCapabilityProviderCard';
import './capabilityFeedbackPreview.css';

const TEXT = {
  title: '能力失效反馈 · 真实接线',
  description: '仅模拟目录与验证状态，不发请求、不读密钥、不修改桌面凭据。',
  invalidate: '模拟模型失效',
  refresh: '重复刷新失效状态',
  restore: '恢复模型',
  target: '设置定位：',
};
const MODEL = 'embeddinggemma:latest';
/** 中文：只含虚构标识的演示 Binding，复用正式身份规则。 */
const binding = createCapabilityBinding({
  domain: 'embedding',
  providerId: 'ollama',
  serviceId: 'embedding',
  source: 'byok',
  secretsProfileId: 'story-only',
  credentialId: 'demo',
  modelId: MODEL,
  validation: 'valid',
});
const noop = () => undefined;

/** 中文：Story 使用内存路由，验证正式设置页通知组件的动作和展示。 */
export function CapabilitySelectionFeedback() {
  return (
    <MemoryRouter initialEntries={['/settings']}>
      <CapabilitySelectionFeedbackPage />
    </MemoryRouter>
  );
}

function CapabilitySelectionFeedbackPage() {
  const state = useSettingsStore();
  useEffect(() => {
    const previous = useSettingsStore.getState();
    resetNotificationRuntimeForStories();
    useSettingsStore.setState({
      ...DEFAULT_SETTINGS,
      byokActiveProfileId: 'story-only',
      capabilityBindingsById: { [binding.bindingId]: binding },
      capabilitySelectionByDomain: {
        embedding: {
          domain: 'embedding',
          bindingId: binding.bindingId,
          modelId: MODEL,
        },
      },
      selectedModelByDomain: {
        ...DEFAULT_SETTINGS.selectedModelByDomain,
        embedding: { ollama: MODEL },
      },
      availableProvidersByDomain: {
        ...DEFAULT_SETTINGS.availableProvidersByDomain,
        embedding: ['ollama'],
      },
    });
    useSettingsStore
      .getState()
      .setCapabilityModelCatalog('embedding', 'ollama', 'byok', [MODEL], {
        secretsProfileId: 'story-only',
        credentialId: 'demo',
      });
    return () => {
      resetNotificationRuntimeForStories();
      useSettingsStore.setState(previous, true);
    };
  }, []);
  getNotificationRuntime();
  const health = state.providerHealthByDomain.embedding.ollama;
  const changeAvailability = (
    /** 中文：模拟目录发现的最终有效状态。 */ valid: boolean
  ) => {
    const settings = useSettingsStore.getState();
    settings.setCapabilityModelCatalog(
      'embedding',
      'ollama',
      'byok',
      valid ? [MODEL] : [],
      { secretsProfileId: 'story-only', credentialId: 'demo' }
    );
    publishModelCatalogProbe({
      settings: useSettingsStore.getState(),
      providerId: 'ollama',
      credential: { secretsProfileId: 'story-only', credentialId: 'demo' },
      catalogs: { embedding: valid ? [MODEL] : [] },
    });
  };
  const handlers = createEmbeddingHandlers({
    embeddingAvailableProviders: state.availableProvidersByDomain.embedding as [
      'ollama',
    ],
    embeddingProvider: 'ollama',
    selectedEmbeddingModels: {
      ollama: state.selectedModelByDomain.embedding.ollama ?? '',
    },
    setEmbeddingCapabilityRoute: (providerId, modelId) => {
      const settings = useSettingsStore.getState();
      const route = resolveEmbeddingCapabilityRouteDecision({
        settings,
        providerId,
        modelId,
        credentialId: 'demo',
      });
      if (route.kind === 'unavailable') {
        settings.setDomainProviderHealth(
          'embedding',
          providerId,
          resolveSelectionFailureHealth(route.reason, 'byok')
        );
        return false;
      }
      settings.setCapabilityRoute(route.binding);
      if (route.binding.validation === 'invalid') {
        reportCapabilitySelectionFailure({
          domain: 'embedding',
          providerId,
          serviceId: route.binding.serviceId,
          source: 'byok',
          reason: route.binding.validationReason ?? 'validation_failed',
        });
      }
      return (
        useSettingsStore.getState().capabilitySelectionByDomain.embedding
          ?.bindingId === route.binding.bindingId
      );
    },
    setEmbeddingModel: noop,
    setDomainSelectedModel: state.setDomainSelectedModel,
    setEmbeddingModelErrorCode: noop,
    validateModelByProvider: {},
  });
  return (
    <div className="capability-feedback-preview">
      <header className="feedback-preview-header">
        <div>
          <h1>{TEXT.title}</h1>
          <p>{TEXT.description}</p>
        </div>
        <SettingsNotificationControl />
      </header>
      <main>
        <div className="feedback-preview-tools mb-5">
          <button type="button" onClick={() => changeAvailability(false)}>
            {TEXT.invalidate}
          </button>
          <button type="button" onClick={() => changeAvailability(false)}>
            {TEXT.refresh}
          </button>
          <button type="button" onClick={() => changeAvailability(true)}>
            {TEXT.restore}
          </button>
        </div>
        <div className="feedback-preview-cards">
          <RemoteCapabilityProviderCard
            domain="embedding"
            providerId="ollama"
            providerName="Ollama"
            text={SETTINGS_PAGE_TEXT.providerSettings.available}
            isSelected={
              state.capabilitySelectionByDomain.embedding?.bindingId ===
              binding.bindingId
            }
            source="byok"
            sourceCapabilities={{ byok: true, server: false }}
            modelOptions={health?.status === 'invalid' ? [] : [MODEL]}
            selectedModel={state.selectedModelByDomain.embedding.ollama ?? ''}
            byokKeySummaries={[]}
            selectedByokKeyId=""
            selectedByokSecretsProfileId="story-only"
            lastValidatedAt={1_791_273_600_000}
            errorCode={null}
            health={health}
            availableCardBase=""
            availableCardSelected=""
            onSelect={() => handlers.handleEmbeddingProviderSelect('ollama')}
            onSourceChange={noop}
            onModelChange={noop}
            onByokKeySelect={noop}
            onByokKeyCopy={noop}
            onByokKeyDelete={noop}
            onRemove={noop}
            onRevalidate={() => changeAvailability(true)}
          />
        </div>
        <SettingsTargetPreview />
      </main>
    </div>
  );
}

function SettingsTargetPreview() {
  const location = useLocation();
  const target = (location.state as { settingsTarget?: unknown } | null)
    ?.settingsTarget;
  return target ? (
    <p className="feedback-preview-output">
      {TEXT.target}
      {JSON.stringify(target)}
    </p>
  ) : null;
}
