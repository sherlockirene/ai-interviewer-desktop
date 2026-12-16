import type { SettingsSnapshot } from 'renderer/store/settings/settingsStoreDefaults';
import type { EmbeddingProviderId } from 'renderer/store/settings/useSettingsStore';
import type { AiProviderId } from 'shared/ai/types';
import type {
  CapabilityBinding,
  CapabilityDomain,
  CapabilitySelection,
  CapabilitySource,
} from 'shared/capabilities/capabilitySelection';
import {
  isCapabilityBindingUsable,
  isCapabilityBindingSelectable,
  createCapabilityBinding as makeCapabilityBinding,
} from 'shared/capabilities/capabilitySelection';
import {
  getCapabilityModelCatalog,
  getCapabilityModelCatalogForBinding,
} from 'shared/capabilities/modelCatalog';
import { resolveExplicitActivationSelection } from './settingsCore.explicitActivation';
import {
  resolveModelCatalogIssue,
  resolveModelProviderHealth,
} from 'renderer/application/domain/providers/providerHealthState';

/** 中文：设置路由策略需要读取的全局非敏感设置快照字段。 */
export type CapabilityRouteSettings = Pick<
  SettingsSnapshot,
  | 'byokActiveProfileId'
  | 'capabilityBindingsById'
  | 'capabilityModelCatalogs'
  | 'capabilitySelectionByDomain'
  | 'providerConfigs'
  | 'providerSourceByDomain'
  | 'selectedModelByDomain'
  | 'serverManagedProvidersByDomain'
>;

/** 中文：AI 卡片选择的决策结果；身份不完整时拒绝，健康异常时保留明确选择。 */
export type AiCapabilityRouteDecision =
  | {
      /** 中文：用户重复点击当前完全相同的已冻结路由，不改选模型。 */
      kind: 'preserve';
      /** 中文：保持原样的正式 AI Binding。 */
      binding: CapabilityBinding;
    }
  | {
      /** 中文：用户新选的 Provider/source/credential/model 已形成路由。 */
      kind: 'select';
      /** 中文：由设置策略组装后等待 Store 原子提交的 Binding。 */
      binding: CapabilityBinding;
    }
  | {
      /** 中文：模型目录或 BYOK 凭据不足，不能切换正式路由。 */
      kind: 'unavailable';
      /** 中文：便于调用方区分路由缺失原因的稳定内部原因。 */
      reason: string;
    };

/** 中文：AI 活动路由选择时必须可验证的完整用户意图。 */
export type AiCapabilityRouteDecisionInput = {
  /** 中文：本次决策读取的设置快照。 */
  settings: CapabilityRouteSettings;
  /** 中文：用户在卡片上明确选择的 AI Provider。 */
  providerId: AiProviderId;
  /** 中文：当前正式 AI Binding 的 Provider；没有活动路由时为空。 */
  activeProvider: AiProviderId | null;
  /** 中文：当前正式 AI Binding 的来源；没有活动路由时为空。 */
  activeSource: CapabilitySource | null;
  /** 中文：设置页安全摘要中当前选中的具体 BYOK 凭据 ID。 */
  credentialId?: string;
  /** 中文：本次选择冻结的安全凭据档案 ID。 */
  secretsProfileId?: string;
};

/** 中文：Embedding 活动路由由 Provider、来源、凭据和模型共同确定。 */
export type EmbeddingCapabilityRouteInput = {
  /** 中文：本次决策读取的设置快照。 */
  settings: CapabilityRouteSettings;
  /** 中文：用户在卡片上明确选择的 Embedding Provider。 */
  providerId: EmbeddingProviderId;
  /** 中文：设置页模型选择器已经选定的模型。 */
  modelId: string;
  /** 中文：设置页安全摘要中当前选中的具体 BYOK 凭据 ID。 */
  credentialId?: string;
};

/** 中文：切换 BYOK 凭据时需要和当前活动路由匹配的目标身份。 */
export type SelectedByokCredentialRouteInput = {
  /** 中文：本次凭据选择读取的设置快照。 */
  settings: CapabilityRouteSettings;
  /** 中文：当前要更新正式路由的 AI 或 Embedding 能力域。 */
  domain: Extract<CapabilityDomain, 'ai' | 'embedding'>;
  /** 中文：目标凭据所属的 Provider。 */
  providerId: string;
  /** 中文：用户在设置页明确选择的目标凭据 ID。 */
  credentialId: string;
  /** 中文：当前激活的安全凭据档案 ID。 */
  activeProfileId: string;
  /** 中文：目标凭据创建或更新时是否通过独立验证。 */
  credentialVerifiedWhenSaved: boolean;
};

/**
 * 中文：集中解析 AI 卡片的活动路由决策，协调器只负责提交原子 Store 更新。
 * 同一已冻结路由保持原 Binding；新路由必须命中对应来源和凭据的模型目录。
 *
 * @param input 中文：AI Provider、来源、凭据档案和模型选择所需的冻结输入。
 */
export const resolveAiCapabilityRouteDecision = (
  input: AiCapabilityRouteDecisionInput
): AiCapabilityRouteDecision => {
  const { settings, providerId } = input;
  const configuredSource = settings.providerSourceByDomain.ai[providerId];
  const source =
    input.activeProvider === providerId && input.activeSource
      ? input.activeSource
      : (configuredSource ??
        (settings.serverManagedProvidersByDomain.ai.includes(providerId)
          ? 'server'
          : 'byok'));
  if (source !== 'byok' && source !== 'server') {
    return { kind: 'unavailable', reason: 'unsupported_source' };
  }

  const activeSelection: CapabilitySelection | undefined =
    settings.capabilitySelectionByDomain.ai;
  const activeBinding = activeSelection
    ? settings.capabilityBindingsById[activeSelection.bindingId]
    : undefined;
  const activeProfileId =
    input.secretsProfileId?.trim() ||
    settings.byokActiveProfileId.trim() ||
    'default';
  const normalizedCredentialId = input.credentialId?.trim() ?? '';
  const preservesCurrentRoute =
    activeBinding?.providerId === providerId &&
    activeBinding.serviceId === 'llm' &&
    activeBinding.source === source &&
    typeof activeBinding.modelId === 'string' &&
    activeBinding.modelId.length > 0 &&
    (source === 'server' ||
      (Boolean(normalizedCredentialId) &&
        activeBinding.secretsProfileId === activeProfileId &&
        activeBinding.credentialId === normalizedCredentialId));
  const availableModels =
    source === 'server'
      ? getCapabilityModelCatalog({
          catalogs: settings.capabilityModelCatalogs,
          domain: 'ai',
          providerId,
          source: 'server',
        })
      : getCapabilityModelCatalog({
          catalogs: settings.capabilityModelCatalogs,
          domain: 'ai',
          providerId,
          source: 'byok',
          credential: {
            secretsProfileId: activeProfileId,
            credentialId: normalizedCredentialId,
          },
        });
  /** 中文：可定位到已保存的完整模型身份时，选择与验证状态分别处理。 */
  const preferredModel = preservesCurrentRoute
    ? activeBinding?.modelId
    : (settings.selectedModelByDomain.ai[providerId] ??
      settings.providerConfigs[providerId]?.model);
  const saved = Object.values(settings.capabilityBindingsById).find(
    binding =>
      binding.domain === 'ai' &&
      binding.providerId === providerId &&
      binding.source === source &&
      binding.modelId === preferredModel &&
      Boolean(binding.modelId?.trim()) &&
      (source === 'server' ||
        (binding.secretsProfileId === activeProfileId &&
          binding.credentialId === normalizedCredentialId &&
          Boolean(normalizedCredentialId)))
  );
  if (saved) {
    const health = resolveModelProviderHealth({
      source,
      selectedModel: saved.modelId ?? '',
      availableModels,
      lastValidatedAt: undefined,
      serverManagedProviders: settings.serverManagedProvidersByDomain.ai,
      providerId,
      binding: saved,
      credentialBindings: Object.values(settings.capabilityBindingsById),
    });
    const binding = {
      ...saved,
      validation: health.status,
      validationReason: health.code ?? undefined,
    };
    return { kind: preservesCurrentRoute ? 'preserve' : 'select', binding };
  }
  const modelSelection = resolveExplicitActivationSelection({
    /** 中文：本次要冻结进正式 AI Binding 的 Provider。 */
    providerId,
    /** 中文：该 Provider 和来源/凭据目录下实际可选择的模型。 */
    availableModels,
    /** 中文：优先保留用户为该 Provider 已选定的模型。 */
    currentAiModel:
      settings.selectedModelByDomain.ai[providerId] ??
      settings.providerConfigs[providerId]?.model ??
      '',
  });
  if (!modelSelection.aiModel) {
    return {
      kind: 'unavailable',
      reason:
        resolveModelCatalogIssue({
          source,
          selectedModel: settings.selectedModelByDomain.ai[providerId] ?? '',
          availableModels,
        })?.code ?? 'model_unavailable',
    };
  }
  if (source === 'byok' && !normalizedCredentialId) {
    return { kind: 'unavailable', reason: 'credential_unavailable' };
  }

  return {
    kind: 'select',
    binding: makeCapabilityBinding({
      /** 中文：本次正式选择属于 AI 能力域。 */
      domain: 'ai',
      /** 中文：Provider 身份来自设置页的明确卡片选择。 */
      providerId,
      /** 中文：AI 文本生成固定使用 LLM Service。 */
      serviceId: 'llm',
      /** 中文：来源由当前正式 Binding 或该 Provider 设置决定。 */
      source,
      /** 中文：BYOK 路由冻结当前安全凭据档案 ID。 */
      secretsProfileId: source === 'byok' ? activeProfileId : undefined,
      /** 中文：BYOK 路由冻结当前安全凭据 ID，不保存密钥明文。 */
      credentialId: source === 'byok' ? normalizedCredentialId : undefined,
      /** 中文：模型来自该来源/凭据的已验证目录及用户选择。 */
      modelId: modelSelection.aiModel,
      /** 中文：只有通过验证的 Provider 能力才允许进入正式选择。 */
      validation: 'valid',
    }),
  };
};

/**
 * 中文：按设置页选中的 Provider、来源、凭据与模型构造 Embedding Binding。
 *
 * @param input 中文：Embedding 活动路由的全局设置和明确用户选择。
 */
export const resolveEmbeddingCapabilityRouteDecision = (
  input: EmbeddingCapabilityRouteInput
): AiCapabilityRouteDecision => {
  const { settings, providerId, modelId } = input;
  const source =
    settings.providerSourceByDomain.embedding[providerId] ??
    (settings.serverManagedProvidersByDomain.embedding.includes(providerId)
      ? 'server'
      : 'byok');
  if (source !== 'byok' && source !== 'server') {
    return { kind: 'unavailable', reason: 'unsupported_source' };
  }
  const credentialId = input.credentialId?.trim() ?? '';
  if (source === 'byok' && !credentialId) {
    return { kind: 'unavailable', reason: 'credential_unavailable' };
  }
  const candidate = makeCapabilityBinding({
    /** 中文：本次路由属于 Embedding 能力域。 */
    domain: 'embedding',
    /** 中文：Provider 身份来自设置页的明确选择。 */
    providerId,
    /** 中文：Embedding 任务使用统一 Embedding Service。 */
    serviceId: 'embedding',
    /** 中文：来源来自设置页 Provider source 配置或账户 Server 清单。 */
    source,
    /** 中文：BYOK 路由冻结当前凭据所在的安全档案。 */
    secretsProfileId:
      source === 'byok'
        ? settings.byokActiveProfileId.trim() || 'default'
        : undefined,
    /** 中文：BYOK 路由只引用当前明确选中的凭据 ID。 */
    credentialId: source === 'byok' ? credentialId : undefined,
    /** 中文：模型来自设置页该 Provider 的模型选择器。 */
    modelId,
    /** 中文：Embedding 卡片仅能选择已经验证可用的能力。 */
    validation: 'valid',
  });
  const catalog = getCapabilityModelCatalogForBinding({
    catalogs: settings.capabilityModelCatalogs,
    binding: candidate,
  });
  const existing = settings.capabilityBindingsById[candidate.bindingId];
  if (existing && modelId.trim()) {
    const health = resolveModelProviderHealth({
      source,
      selectedModel: modelId,
      availableModels: catalog,
      lastValidatedAt: undefined,
      serverManagedProviders: settings.serverManagedProvidersByDomain.embedding,
      providerId,
      binding: existing,
      credentialBindings: Object.values(settings.capabilityBindingsById),
    });
    return {
      kind: 'select',
      binding: {
        ...existing,
        validation: health.status,
        validationReason: health.code ?? undefined,
      },
    };
  }
  const catalogIssue = resolveModelCatalogIssue({
    source,
    selectedModel: modelId,
    availableModels: catalog,
  });
  if (catalogIssue)
    return {
      kind: 'unavailable',
      reason: catalogIssue.code ?? 'model_unavailable',
    };
  return { kind: 'select', binding: candidate };
};

/**
 * 中文：保存过的完整目标 Binding 可被明确选中；新身份仍须有独立验证证据。
 *
 * @param input 中文：正式路由、目标凭据和凭据独立验证事实。
 */
export const resolveSelectedByokCredentialBinding = (
  input: SelectedByokCredentialRouteInput
): CapabilityBinding | null => {
  const {
    settings,
    domain,
    providerId,
    credentialId,
    credentialVerifiedWhenSaved,
  } = input;
  const selection = settings.capabilitySelectionByDomain[domain];
  const binding = selection
    ? settings.capabilityBindingsById[selection.bindingId]
    : undefined;
  const activeProfileId = input.activeProfileId.trim() || 'default';
  const normalizedCredentialId = credentialId.trim();
  if (
    !normalizedCredentialId ||
    binding?.domain !== domain ||
    binding.providerId !== providerId ||
    binding.source !== 'byok' ||
    binding.secretsProfileId !== activeProfileId
  ) {
    return null;
  }

  const candidateBinding = makeCapabilityBinding({
    /** 中文：目标凭据 Binding 继承当前活动能力域。 */
    domain,
    /** 中文：目标凭据必须属于当前活动 Provider。 */
    providerId: binding.providerId,
    /** 中文：切换凭据不改变当前 Provider Service。 */
    serviceId: binding.serviceId,
    /** 中文：设置页只允许在 BYOK 路由中切换 BYOK 凭据。 */
    source: 'byok',
    /** 中文：目标凭据必须与当前安全档案一致。 */
    secretsProfileId: binding.secretsProfileId,
    /** 中文：使用用户在凭据选择器明确选择的新凭据 ID。 */
    credentialId: normalizedCredentialId,
    /** 中文：切换凭据保留当前活动模型。 */
    modelId: binding.modelId,
    /** 中文：候选状态初始为未知，除非它有自己的验证证据。 */
    validation: 'unknown',
  });
  const existingTargetBinding =
    settings.capabilityBindingsById[candidateBinding.bindingId];
  if (existingTargetBinding && isCapabilityBindingSelectable(existingTargetBinding)) {
    return existingTargetBinding;
  }
  const targetBinding =
    existingTargetBinding ??
    (credentialVerifiedWhenSaved
      ? { ...candidateBinding, validation: 'valid' as const }
      : candidateBinding);
  return isCapabilityBindingUsable(targetBinding) ? targetBinding : null;
};

/** 中文：正式 Binding 投影到凭据选择器时需要的摘要事实。 */
type ProjectFormalBindingCredentialSelectionInput = {
  /** 中文：当前凭据选择器对应的 AI 或 Embedding 能力域。 */
  domain: 'ai' | 'embedding';
  /** 中文：凭据摘要 Hook 当前投影出的 Provider → 凭据 ID。 */
  selectedIds: Record<string, string>;
  /** 中文：当前活动安全凭据档案 ID。 */
  activeProfileId: string;
  /** 中文：Store 中该能力域当前正式冻结的 Binding。 */
  binding: CapabilityBinding | undefined;
  /** 中文：确认正式凭据仍存在于摘要中的只读查询。 */
  credentialExists: (
    /** 中文：正式凭据归属的 Provider。 */
    providerId: string,
    /** 中文：正式 Binding 冻结的凭据 ID。 */
    credentialId: string
  ) => boolean;
};

/**
 * 中文：当前档案内的正式 BYOK Binding 优先决定 UI 凭据选中值；
 * Binding 不属于当前档案时保留摘要结果，缺失的正式凭据则显示未选择。
 */
export const projectFormalBindingCredentialSelection = (
  /** 中文：当前路由身份、活动档案及凭据摘要查询。 */
  input: ProjectFormalBindingCredentialSelectionInput
): Record<string, string> => {
  const binding = input.binding;
  const activeProfileId = input.activeProfileId.trim() || 'default';
  if (
    binding?.domain !== input.domain ||
    binding.source !== 'byok' ||
    binding.secretsProfileId !== activeProfileId ||
    !binding.credentialId?.trim()
  ) {
    return input.selectedIds;
  }
  const providerId = binding.providerId;
  const credentialId = binding.credentialId.trim();
  return {
    ...input.selectedIds,
    [providerId]: input.credentialExists(providerId, credentialId)
      ? credentialId
      : '',
  };
};
