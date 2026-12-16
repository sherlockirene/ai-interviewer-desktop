// Fixtures for SettingsProviderSection tests.
// @vitest-environment jsdom
import type * as React from 'react';
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, vi } from 'vitest';
import {
  createEmptyAiModelOptions,
  createEmptyAiProviderSourceCapabilities,
  createEmptyAiProviderOrigins,
  createEmptyAiSelectedModels,
  createEmptyAiLastValidatedAt,
  createEmptyAiProviderErrors,
} from 'renderer/features/settings/__fixtures__/providerFixtures';
import type { AiTaskParameterConfig, AiTaskType } from 'lib/ai/types';
import type { ProviderHealthState } from
  'renderer/store/settings/settingsStoreDefaults';
import type {
  CapabilityBinding,
  CapabilitySelection,
} from 'shared/capabilities/capabilitySelection';

import { SETTINGS_PAGE_TEXT } from '../text/settingsPageText';
import { SettingsProviderSection } from '../sections/provider/ui/SettingsProviderSection';

const mountedRoots: ReturnType<typeof createRoot>[] = [];

/** 中文：默认 UI 夹具使用一个真实可执行的 macOS 本地 STT Binding。 */
const DEFAULT_MACOS_STT_BINDING: CapabilityBinding = {
  /** 中文：默认本地 STT 绑定的稳定身份。 */
  bindingId: 'stt:macos:macos-native:local::',
  /** 中文：绑定所属能力域。 */
  domain: 'stt',
  /** 中文：默认 macOS 本地 Provider。 */
  providerId: 'macos',
  /** 中文：默认 macOS 原生 Service。 */
  serviceId: 'macos-native',
  /** 中文：本地能力不进入 BYOK 或 Server 计费。 */
  source: 'local',
  /** 中文：内置本地能力无需凭据即可执行。 */
  validation: 'valid',
};

/** 中文：默认夹具冻结 macOS 本地 STT，测试可通过 props 覆盖。 */
const DEFAULT_MACOS_STT_SELECTION: CapabilitySelection = {
  /** 中文：选择所属能力域。 */
  domain: 'stt',
  /** 中文：指向默认 macOS 本地 Binding。 */
  bindingId: DEFAULT_MACOS_STT_BINDING.bindingId,
};

export const renderSection = (
  props: Partial<React.ComponentProps<typeof SettingsProviderSection>> = {}
) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mountedRoots.push(root);
  const onAiModelChange = vi.fn();
  const onAiTaskModelOverrideChange = vi.fn();
  const onAiTaskParameterOverrideChange = vi.fn();
  const onEmbeddingModelChange = vi.fn();
  const onAiProviderSourceChange = vi.fn();
  const onSttServiceChange = vi.fn();
  const onAiByokKeySelect = vi.fn();
  const onAiByokKeyCopy = vi.fn();
  const onAiByokKeyDelete = vi.fn();
  const onProviderValidate = vi.fn();
  const onEmbeddingByokKeySelect = vi.fn();
  const onEmbeddingByokKeyCopy = vi.fn();
  const onEmbeddingByokKeyDelete = vi.fn();
  const onEmbeddingProviderRevalidate = vi.fn();
  const onSttProviderRevalidate = vi.fn();
  const onByokActiveProfileChange = vi.fn();
  const onByokProfileCreate = vi.fn();
  const onByokProfileRename = vi.fn();
  const onByokProfileDelete = vi.fn();
  const onByokAddProviderChange = vi.fn();
  const onByokAddLabelChange = vi.fn();
  const onByokAddFieldValueChange = vi.fn();
  const onByokAddSubmit = vi.fn();

  const ControlledSection = () => {
    const [taskOverrides, setTaskOverrides] = useState<
      Partial<Record<AiTaskType, string | null>> | undefined
    >(
      Object.hasOwn(props, 'aiTaskModelOverrides')
        ? props.aiTaskModelOverrides
        : undefined
    );
    const [taskResourceConfig, setTaskResourceConfig] =
      useState<AiTaskParameterConfig>(props.aiTaskParameterConfig ?? {});

    return (
      <SettingsProviderSection
        heading="Available Providers"
        description="Select a verified provider for each service."
        text={SETTINGS_PAGE_TEXT.providerSettings.available}
        textAvailableProviders={['openai']}
        activeAiProvider="openai"
        aiProviderOrigins={createEmptyAiProviderOrigins()}
        aiProviderSourceCapabilities={createEmptyAiProviderSourceCapabilities()}
        providerLastValidatedAt={createEmptyAiLastValidatedAt()}
        aiModelOptions={createEmptyAiModelOptions()}
        aiSelectedModels={createEmptyAiSelectedModels()}
        aiProviderErrors={createEmptyAiProviderErrors()}
        aiProviderHealth={{} as Partial<Record<string, ProviderHealthState>>}
        byokCredentialSummariesByProvider={{
          openai: [
            {
              credentialId: 'default',
              displayMask: '****test',
              createdAt: Date.now(),
              updatedAt: Date.now(),
            },
          ],
          claude: [],
          aliyun: [],
          ollama: [],
        }}
        aiByokSelectedKeyIds={{
          openai: 'default',
          claude: '',
          aliyun: '',
          ollama: '',
        }}
        embeddingByokSelectedKeyIds={{
          openai: 'default',
          claude: '',
          aliyun: '',
          ollama: '',
        }}
        byokProfiles={['default', 'work']}
        byokActiveProfileId="default"
        onAiModelChange={onAiModelChange}
        onAiTaskModelOverrideChange={(taskType, value) => {
          onAiTaskModelOverrideChange(taskType, value);
          setTaskOverrides(state => ({
            ...state,
            [taskType]: value,
          }));
        }}
        onAiTaskParameterOverrideChange={(
          providerId,
          modelId,
          taskType,
          value
        ) => {
          onAiTaskParameterOverrideChange(
            providerId,
            modelId,
            taskType,
            value
          );
          setTaskResourceConfig(state => ({
            ...state,
            [providerId]: {
              ...(state[providerId] ?? {}),
              [modelId]: {
                ...(state[providerId]?.[modelId] ?? {}),
                [taskType]: value ?? undefined,
              },
            },
          }));
        }}
        onByokActiveProfileChange={onByokActiveProfileChange}
        onByokProfileCreate={onByokProfileCreate}
        onByokProfileRename={onByokProfileRename}
        onByokProfileDelete={onByokProfileDelete}
        onAiByokKeySelect={onAiByokKeySelect}
        onAiByokKeyCopy={onAiByokKeyCopy}
        onAiByokKeyDelete={onAiByokKeyDelete}
        onEmbeddingByokKeySelect={onEmbeddingByokKeySelect}
        onEmbeddingByokKeyCopy={onEmbeddingByokKeyCopy}
        onEmbeddingByokKeyDelete={onEmbeddingByokKeyDelete}
        byokAddProvider="openai"
        byokAddLabel="Personal"
        byokAddFieldValues={{
          'openai.apiKey': 'sk-test',
          'openai.baseUrl': 'https://api.openai.com/v1',
        }}
        byokAddStatus="idle"
        byokAddErrorMessage={null}
        onByokAddProviderChange={onByokAddProviderChange}
        onByokAddLabelChange={onByokAddLabelChange}
        onByokAddFieldValueChange={onByokAddFieldValueChange}
        onByokAddSubmit={onByokAddSubmit}
        embeddingAvailableProviders={['ollama']}
        activeEmbeddingProvider={null}
        embeddingProviderOrigins={{
          openai: null,
          ollama: 'byok',
          aliyun: null,
        }}
        embeddingProviderSourceCapabilities={{
          openai: { byok: false, server: false },
          ollama: { byok: true, server: false },
          aliyun: { byok: false, server: false },
        }}
        embeddingProviderLastValidatedAt={{
          ollama: Date.now(),
          aliyun: null,
        }}
        embeddingModelOptions={{
          ollama: ['embeddinggemma'],
          aliyun: [],
        }}
        embeddingSelectedModels={{ ollama: '', aliyun: '' }}
        embeddingProviderErrors={{ ollama: null, aliyun: null }}
        embeddingProviderHealth={{} as Partial<
          Record<string, ProviderHealthState>
        >}
        onEmbeddingModelChange={onEmbeddingModelChange}
        sttAvailableProviders={['macos']}
        sttCapabilityBindings={[DEFAULT_MACOS_STT_BINDING]}
        sttCapabilitySelection={DEFAULT_MACOS_STT_SELECTION}
        sttLastValidatedAt={{
          macos: null,
          openai: null,
          'tencent-asr': null,
        }}
        sttProviderHealth={{} as Partial<Record<string, ProviderHealthState>>}
        onAiProviderChange={() => undefined}
        onAiProviderSourceChange={onAiProviderSourceChange}
        onAvailableProviderRemove={() => undefined}
        onAiProviderRevalidate={onProviderValidate}
        onEmbeddingProviderChange={() => undefined}
        onEmbeddingProviderRevalidate={onEmbeddingProviderRevalidate}
        onSttServiceChange={onSttServiceChange}
        onSttProviderRemove={() => undefined}
        onSttProviderRevalidate={onSttProviderRevalidate}
        {...props}
        aiTaskModelOverrides={taskOverrides}
        aiTaskParameterConfig={taskResourceConfig}
      />
    );
  };

  act(() => {
    root.render(<ControlledSection />);
  });

  return {
    container,
    onAiModelChange,
    onAiTaskModelOverrideChange,
    onAiTaskParameterOverrideChange,
    onEmbeddingModelChange,
    onAiProviderSourceChange,
    onSttServiceChange,
    onAiByokKeySelect,
    onAiByokKeyCopy,
    onAiByokKeyDelete,
    onProviderValidate,
    onEmbeddingByokKeySelect,
    onEmbeddingByokKeyCopy,
    onEmbeddingByokKeyDelete,
    onEmbeddingProviderRevalidate,
    onSttProviderRevalidate,
    onByokActiveProfileChange,
    onByokProfileCreate,
    onByokProfileRename,
    onByokProfileDelete,
    onByokAddProviderChange,
    onByokAddLabelChange,
    onByokAddFieldValueChange,
    onByokAddSubmit,
  };
};

export const cleanupMountedRoots = () => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
};

export const afterEachCleanup = () => {
  afterEach(() => {
    cleanupMountedRoots();
  });
};
