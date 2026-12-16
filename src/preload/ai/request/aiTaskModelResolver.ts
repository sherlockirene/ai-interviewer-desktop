// Resolves each AI task from its frozen capability selection.
import type { AiTaskType } from 'lib/ai/types';
import { normalizeAiProviderId } from 'shared/ai/providerId';
import type { AiProviderId } from 'shared/ai/types';
import {
  type CapabilitySelection,
  isCapabilityBindingUsable,
  resolveCapabilitySelectionBinding,
} from 'shared/capabilities/capabilitySelection';
import { getCapabilityModelCatalogForBinding } from 'shared/capabilities/modelCatalog';
import type { AiSettingsSnapshot } from '../core/aiConfig';

export type AiTaskRoute = {
  /** 中文：正式绑定身份，用于读取精确任务参数。 */
  bindingId?: string;
  /** 中文：从本任务正式 Binding 得出的 Provider；缺失时不猜默认值。 */
  providerId: AiProviderId | null;
  /** 中文：本任务正式 Binding 冻结的 BYOK 或 Server 来源。 */
  providerSource?: 'byok' | 'server';
  /** 中文：本任务 Binding 冻结的安全存储档案 ID。 */
  secretsProfileId?: string;
  /** 中文：本任务 Binding 冻结的 BYOK 安全凭据 ID。 */
  credentialId?: string;
  /** 中文：本任务 Binding 冻结的模型；任务没有单独选择时为基础模型。 */
  selectedModel?: string;
};

/**
 * 中文：只从正式 Selection 解析可执行绑定，避免各任务路由重复校验。
 * Selection 存在但 Binding 失效时返回 null，由调用方决定是否失败关闭。
 *
 * @param snapshot 中文：设置边界冻结的 AI 能力快照。
 * @param selection 中文：本任务选择或继承的 AI 正式 Selection。
 */
const resolveSelectedAiBinding = (
  snapshot: AiSettingsSnapshot,
  selection: CapabilitySelection | undefined
) => {
  if (!selection || selection.domain !== 'ai') {
    return null;
  }
  const binding = resolveCapabilitySelectionBinding(
    selection,
    Object.values(snapshot.capabilityBindingsById ?? {})
  );
  return binding?.domain === 'ai' && isCapabilityBindingUsable(binding)
    ? binding
    : null;
};

export const resolveAiTaskRoute = (input: {
  /** 中文：本次请求读取到的设置快照；路由只以正式 Binding 为准。 */
  snapshot: AiSettingsSnapshot;
  /** 中文：本次请求所属任务；用于读取该任务独立的正式 Binding。 */
  taskType?: AiTaskType;
}): AiTaskRoute => {
  const { snapshot, taskType } = input;
  const taskSelection = taskType
    ? snapshot.capabilitySelectionByTask?.[taskType]
    : undefined;
  const selection = taskSelection ?? snapshot.capabilitySelectionByDomain?.ai;
  const selectedBinding = resolveSelectedAiBinding(snapshot, selection);

  if (taskSelection && !selectedBinding) {
    throw new Error(
      `Task "${taskType}" has an invalid or unavailable AI capability binding.`
    );
  }

  const selectedProvider = normalizeAiProviderId(selectedBinding?.providerId);
  const providerSource =
    selectedBinding?.source === 'byok' || selectedBinding?.source === 'server'
      ? selectedBinding.source
      : undefined;
  const credentialReference =
    providerSource === 'byok' && selectedBinding
      ? {
          secretsProfileId: selectedBinding.secretsProfileId,
          credentialId: selectedBinding.credentialId,
        }
      : {};
  const availableModels =
    selectedProvider && providerSource && selectedBinding
      ? getCapabilityModelCatalogForBinding({
          catalogs: snapshot.capabilityModelCatalogs,
          binding: selectedBinding,
        })
      : undefined;
  const selectedModel = selectedBinding?.modelId?.trim() || undefined;

  if (
    selectedModel &&
    availableModels !== undefined &&
    !availableModels.includes(selectedModel)
  ) {
    throw new Error(
      `Selected model "${selectedModel}" is not available for provider "${selectedProvider}" and source "${providerSource}". ` +
        `Available models: ${availableModels.join(', ') || 'none'}. Please select an available model.`
    );
  }

  return {
    bindingId: selectedBinding?.bindingId,
    providerId: selectedProvider,
    providerSource,
    ...credentialReference,
    ...(selectedModel ? { selectedModel } : {}),
  };
};
