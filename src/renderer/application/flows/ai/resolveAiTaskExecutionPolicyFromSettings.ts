import {
  freezeAiTaskExecutionPolicy,
  resolveAiTaskExecutionPolicy,
} from 'lib/ai/policy/aiTaskExecutionPolicyResolver';
import type { AiRequestResourcePolicy, AiTaskType } from 'lib/ai/types';
import { capabilityHealthRegistry } from 'renderer/application/domain/providers/capabilityHealthRegistry';
import type { SettingsSnapshot } from 'renderer/store/settings/settingsStoreDefaults';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { resolveModelCapabilitiesForSource } from 'shared/ai/modelCapabilities';
import { normalizeAiProviderId } from 'shared/ai/providerId';
import { resolveCapabilitySelectionBinding } from 'shared/capabilities/capabilitySelection';
import type { CapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { getCapabilityModelCatalogForBinding } from 'shared/capabilities/modelCatalog';
import { resolveBuiltinAiProviderManifest } from 'shared/providers';
import { resolveEffectiveAiBinding } from './effectiveAiFallback';

type SelectedAiCapability = {
  /** 中文：精确参数覆盖所属的正式 Binding。 */
  bindingId: string;
  /** 中文：设置层正式选择的 Provider。 */
  providerId: string;
  /** 中文：设置层正式选择的计费/凭据来源。 */
  source: 'byok' | 'server';
  /** 中文：设置层正式绑定的模型；缺失表示当前策略无法推断模型能力。 */
  modelId: string;
  /** 中文：BYOK 任务使用的被冻结凭据身份；Server 任务不填写。 */
  credential?: { secretsProfileId: string; credentialId: string };
};

/**
 * 中文：从正式 AI Binding/Selection 读取请求路由。
 *
 * 旧的 Provider、来源和模型字段只是迁移/UI 镜像，不能参与执行策略计算。
 */
const resolveSelectedAiCapability = (
  /** 中文：当前设置快照；只消费设置边界冻结的正式 AI 选择。 */
  snapshot: Partial<SettingsSnapshot>,
  /** 中文：资源策略必须读取对应任务的绑定，而不是独立模型字符串。 */
  taskType: AiTaskType
): SelectedAiCapability | null => {
  const selection =
    snapshot.capabilitySelectionByTask?.[taskType] ??
    snapshot.capabilitySelectionByDomain?.ai;
  const binding = resolveCapabilitySelectionBinding(
    selection,
    Object.values(snapshot.capabilityBindingsById ?? {})
  );
  const providerId = normalizeAiProviderId(binding?.providerId);
  if (
    !selection ||
    !binding ||
    binding.domain !== 'ai' ||
    !providerId ||
    (binding.source !== 'byok' && binding.source !== 'server')
  ) {
    return null;
  }
  return {
    bindingId: binding.bindingId,
    providerId,
    source: binding.source,
    modelId: (selection.modelId ?? binding.modelId ?? '').trim(),
    ...(binding.source === 'byok' &&
    binding.secretsProfileId?.trim() &&
    binding.credentialId?.trim()
      ? {
          credential: {
            secretsProfileId: binding.secretsProfileId.trim(),
            credentialId: binding.credentialId.trim(),
          },
        }
      : {}),
  };
};

/** 从现有设置真相源读取任务策略，不创建新的 Provider 或模型路由。 */
export const resolveAiTaskExecutionPolicyFromSettings = (input: {
  /** 当前 AI 任务。 */
  taskType: AiTaskType;
  /** TaskSpec 自己声明的资源默认值。 */
  taskResourcePolicy?: AiRequestResourcePolicy;
  /** 测试或纯函数调用传入的设置快照；生产默认读取现有 Zustand 设置。 */
  snapshot?: Partial<SettingsSnapshot>;
  /** Called before a backup is selected, so routing cannot silently switch. */
  onFallback?: (
    preferred: CapabilityBinding,
    actual: CapabilityBinding
  ) => void;
}) => {
  const originalSnapshot = input.snapshot ?? useSettingsStore.getState();
  let snapshot = originalSnapshot;
  if (input.onFallback) {
    const result = resolveEffectiveAiBinding({
      snapshot: originalSnapshot,
      taskType: input.taskType,
      health: binding => {
        const selection =
          originalSnapshot.capabilitySelectionByTask?.[input.taskType] ??
          originalSnapshot.capabilitySelectionByDomain?.ai;
        const model =
          selection?.bindingId === binding.bindingId
            ? (selection.modelId ?? binding.modelId)
            : binding.modelId;
        const providerId = normalizeAiProviderId(binding.providerId);
        const baseUrl = providerId
          ? (originalSnapshot.providerConfigs?.[providerId]?.baseUrl ??
            resolveBuiltinAiProviderManifest(providerId)?.runtimeDefaults
              ?.baseUrl ??
            '')
          : '';
        const key = JSON.stringify([binding.bindingId, model, baseUrl]);
        const latest = capabilityHealthRegistry.getLatest(key);
        return latest.status === 'unavailable'
          ? latest.status
          : capabilityHealthRegistry.get(key, Date.now()).status;
      },
    });
    if (result.status === 'available' && result.fallback) {
      const previous =
        originalSnapshot.capabilitySelectionByTask?.[input.taskType] ??
        originalSnapshot.capabilitySelectionByDomain?.ai;
      const preferred =
        previous &&
        originalSnapshot.capabilityBindingsById?.[previous.bindingId];
      if (preferred) {
        input.onFallback(preferred, result.binding);
        snapshot = {
          ...originalSnapshot,
          capabilitySelectionByTask: {
            ...originalSnapshot.capabilitySelectionByTask,
            [input.taskType]: {
              domain: 'ai',
              bindingId: result.binding.bindingId,
              modelId: result.binding.modelId,
            },
          },
        };
      }
    }
  }
  const selectedAiCapability = resolveSelectedAiCapability(
    snapshot,
    input.taskType
  );
  const providerId = selectedAiCapability?.providerId ?? '';
  const modelId = selectedAiCapability?.modelId ?? '';
  const source = selectedAiCapability?.source ?? 'byok';
  const modelCapability =
    providerId && modelId
      ? resolveModelCapabilitiesForSource({
          modelCapabilitiesBySource: snapshot.aiModelCapabilitiesBySource,
          providerId,
          source,
          credential: selectedAiCapability?.credential,
        })?.[modelId]
      : undefined;

  const policy = resolveAiTaskExecutionPolicy({
    taskType: input.taskType,
    providerId,
    modelId,
    modelCapability,
    bindingId: selectedAiCapability?.bindingId,
    reasoning: snapshot.aiDefaultReasoning,
    taskResourcePolicy: input.taskResourcePolicy,
    resourceConfig: snapshot.aiTaskParameterConfig,
    defaultMaxOutputTokens: snapshot.aiDefaultMaxOutputTokens,
  });
  const selection =
    snapshot.capabilitySelectionByTask?.[input.taskType] ??
    snapshot.capabilitySelectionByDomain?.ai;
  const binding = resolveCapabilitySelectionBinding(
    selection,
    Object.values(snapshot.capabilityBindingsById ?? {})
  );
  if (!binding || !selectedAiCapability) return policy;
  const models = getCapabilityModelCatalogForBinding({
    catalogs: snapshot.capabilityModelCatalogs,
    binding,
  });
  return freezeAiTaskExecutionPolicy({
    ...policy,
    selectionSnapshot: Object.freeze({
      binding: Object.freeze({ ...binding, modelId }),
      ...(models !== undefined
        ? { availableModels: Object.freeze([...models]) }
        : {}),
      ...(modelCapability
        ? { modelCapability: structuredClone(modelCapability) }
        : {}),
      ...(policy.reasoning
        ? { reasoning: Object.freeze({ ...policy.reasoning }) }
        : {}),
      baseUrl: snapshot.providerConfigs?.[providerId]?.baseUrl,
    }),
  });
};
