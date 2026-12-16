// Unified settings selectors hook for store state and runtime derivation.
import { useMemo } from 'react';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import type { EmbeddingProviderId } from 'renderer/store/settings/useSettingsStore';
import type { AiProviderId } from 'shared/ai/types';
import {
  type CapabilityBinding,
  type CapabilityDomain,
  type CapabilitySelection,
  type CapabilitySource,
  isCapabilitySelectionUsable,
  isCapabilityBindingSelectable,
  resolveCapabilitySelectionBinding,
} from 'shared/capabilities/capabilitySelection';
import type { OcrProviderId } from 'shared/ocr/capabilityRoute';
import type { SttProviderId } from 'shared/stt/types';

type ProviderConfig = {
  baseUrl?: string;
  model?: string;
};

type ProviderConfigs = Partial<Record<string, ProviderConfig>>;
type SelectedModelByDomain = {
  ai: Partial<Record<AiProviderId, string>>;
  embedding: Partial<Record<EmbeddingProviderId, string>>;
};

type ResolveCoreRuntimeStateInput = {
  providerConfigs: ProviderConfigs;
  selectedModelByDomain: SelectedModelByDomain;
  /** 中文：设置单例中按稳定 ID 保存的完整能力绑定。 */
  capabilityBindingsById: Record<string, CapabilityBinding>;
  /** 中文：设置单例中按能力域保存的完整能力选择。 */
  capabilitySelectionByDomain: Partial<
    Record<CapabilityDomain, CapabilitySelection>
  >;
};

type CoreRuntimeState = {
  currentOpenAiBaseUrl: string;
  currentOpenAiModel: string;
  currentClaudeModel: string;
  currentOllamaBaseUrl: string;
  currentOllamaModel: string;
  activeEmbeddingProvider: EmbeddingProviderId | null;
  /** 中文：当前 Embedding 正式 Binding 冻结的 BYOK/Server 来源。 */
  activeEmbeddingSource: CapabilitySource | null;
  activeAiProvider: AiProviderId | null;
  /** 中文：当前 AI 正式 Binding 冻结的 BYOK/Server 来源。 */
  activeAiSource: CapabilitySource | null;
  /** 中文：当前 AI 正式 Binding 冻结的模型；旧模型镜像不参与活动模型展示。 */
  activeAiModel: string;
  activeSttProvider: SttProviderId | null;
  /** 中文：当前冻结前的 STT 资源来源，用于区分 BYOK、Server 和本地能力。 */
  activeSttSource: CapabilitySource | null;
  /** 中文：当前 OCR 卡片的活动 Provider，只从正式 OCR Binding 派生。 */
  activeOcrProvider: OcrProviderId | null;
};

/**
 * 中文：从正式选择和每 Provider 模型偏好中解析指定 AI Provider 的模型。
 *
 * 正式 CapabilitySelection 优先；旧字段只保留给尚未迁移的设置界面读取，
 * 不允许一个 Provider 的冻结选择污染另一个 Provider 的模型。
 */
const resolveAiModelForProvider = (
  /** 中文：当前设置快照，包含正式选择和迁移期旧字段。 */
  input: ResolveCoreRuntimeStateInput,
  /** 中文：待解析模型的 Provider 标识。 */
  providerId: string,
  /** 中文：当前 AI 域的正式选择。 */
  selection: CapabilitySelection | undefined,
  /** 中文：正式选择对应的 Binding；可能暂时不存在。 */
  binding: CapabilityBinding | null
): string => {
  const selectedModel =
    binding?.providerId === providerId
      ? (selection?.modelId ?? binding.modelId)
      : undefined;
  if (binding?.providerId === providerId) {
    return selectedModel ?? '';
  }
  return (
    selectedModel ??
    input.selectedModelByDomain.ai[providerId] ??
    input.providerConfigs[providerId]?.model ??
    ''
  );
};

export const resolveCoreRuntimeState = (
  /** 中文：设置单例快照；当前 AI 选择只由正式 Selection/Binding 派生。 */
  input: ResolveCoreRuntimeStateInput
): CoreRuntimeState => {
  const currentOpenAiBaseUrl = input.providerConfigs.openai?.baseUrl ?? '';
  const aiSelection = input.capabilitySelectionByDomain.ai;
  const aiBinding = aiSelection
    ? input.capabilityBindingsById[aiSelection.bindingId]
    : null;
  const embeddingSelection = input.capabilitySelectionByDomain.embedding;
  const embeddingBinding = embeddingSelection
    ? input.capabilityBindingsById[embeddingSelection.bindingId]
    : null;
  const currentOpenAiModel = resolveAiModelForProvider(
    input,
    'openai',
    aiSelection,
    aiBinding
  );
  const currentClaudeModel = resolveAiModelForProvider(
    input,
    'claude',
    aiSelection,
    aiBinding
  );
  const currentOllamaBaseUrl = input.providerConfigs.ollama?.baseUrl ?? '';
  const currentOllamaModel = resolveAiModelForProvider(
    input,
    'ollama',
    aiSelection,
    aiBinding
  );
  const activeEmbeddingProvider = (
    embeddingBinding &&
    isCapabilityBindingSelectable(embeddingBinding)
      ? embeddingBinding.providerId
      : null
  ) as EmbeddingProviderId | null;
  const activeEmbeddingSource =
    embeddingBinding &&
    isCapabilityBindingSelectable(embeddingBinding)
      ? embeddingBinding.source
      : null;
  const activeAiSelectionIsConfigured = Boolean(
    aiBinding && isCapabilityBindingSelectable(aiBinding)
  );
  const activeAiProvider = (
    activeAiSelectionIsConfigured ? aiBinding?.providerId : null
  ) as AiProviderId | null;
  const activeAiSource = activeAiSelectionIsConfigured
    ? (aiBinding?.source ?? null)
    : null;
  const activeAiModel = activeAiSelectionIsConfigured
    ? aiSelection?.modelId?.trim() || aiBinding?.modelId?.trim() || ''
    : '';
  const sttSelection = input.capabilitySelectionByDomain.stt;
  const sttBindings = Object.values(input.capabilityBindingsById);
  const sttBinding =
    sttSelection && isCapabilitySelectionUsable(sttSelection, sttBindings)
      ? sttBindings.find(
          binding => binding.bindingId === sttSelection.bindingId
        )
      : null;
  const activeSttProvider = (sttBinding?.providerId ??
    null) as SttProviderId | null;
  const activeSttSource = sttBinding?.source ?? null;
  const ocrBinding = resolveCapabilitySelectionBinding(
    input.capabilitySelectionByDomain.ocr,
    Object.values(input.capabilityBindingsById)
  );
  const activeOcrProvider = (ocrBinding?.providerId ??
    null) as OcrProviderId | null;

  return {
    currentOpenAiBaseUrl,
    currentOpenAiModel,
    currentClaudeModel,
    currentOllamaBaseUrl,
    currentOllamaModel,
    activeEmbeddingProvider,
    activeEmbeddingSource,
    activeAiProvider,
    activeAiSource,
    activeAiModel,
    activeSttProvider,
    activeSttSource,
    activeOcrProvider,
  };
};

/**
 * Unified hook for accessing settings store state with memoized selectors.
 * Combines raw store selectors with derived runtime state computation.
 */
export const useSettingsSelectors = () => {
  const store = useSettingsStore();

  const runtimeState = useMemo(() => {
    return resolveCoreRuntimeState({
      providerConfigs: store.providerConfigs,
      selectedModelByDomain: store.selectedModelByDomain,
      capabilityBindingsById: store.capabilityBindingsById,
      capabilitySelectionByDomain: store.capabilitySelectionByDomain,
    });
  }, [
    store.providerConfigs,
    store.selectedModelByDomain,
    store.capabilityBindingsById,
    store.capabilitySelectionByDomain,
  ]);

  return {
    // Raw store state
    ...store,
    // Derived runtime state
    ...runtimeState,
    /** 中文：设置页需要的名称是派生值，不再对应第二份持久化字段。 */
    embeddingProvider: runtimeState.activeEmbeddingProvider,
  };
};

/**
 * Legacy hook name for backward compatibility.
 * @deprecated Use useSettingsSelectors instead.
 */
export const useSettingCoreStoreSelectors = useSettingsSelectors;
