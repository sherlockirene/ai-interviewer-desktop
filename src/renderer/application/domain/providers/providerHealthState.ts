import type {
  ProviderHealthCode,
  ProviderHealthState,
} from 'renderer/store/settings/settingsStoreDefaults';
// Provider health resolution helpers keep invalid selections visible in settings.
import type {
  CapabilityDomain,
  ProviderSource,
  SttProviderSource,
} from 'renderer/store/settings/useSettingsStore';
import type { CapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { getCapabilityModelCatalogForBinding } from 'shared/capabilities/modelCatalog';
import type {
  CapabilityCredentialIdentity,
  ModelCatalogsByDomain,
} from 'shared/capabilities/modelCatalog';

/** 中文：一次目录探测只更新同档案、同凭据的绑定健康，不写用户选择。 */
export const publishModelCatalogProbe = (input: {
  /** 中文：实时设置状态与健康写入端口。 */
  settings: Pick<
    ReturnType<
      typeof import(
        'renderer/store/settings/useSettingsStore'
      ).useSettingsStore.getState
    >,
    | 'capabilityBindingsById'
    | 'capabilitySelectionByDomain'
    | 'upsertCapabilityBinding'
    | 'setDomainProviderHealth'
  >;
  /** 中文：被探测的服务商。 */
  providerId: string;
  /** 中文：被探测的安全档案与稳定凭据身份。 */
  credential: CapabilityCredentialIdentity;
  /** 中文：成功探测的能力目录；失败时不传，保留原缓存。 */
  catalogs?: ModelCatalogsByDomain;
  /** 中文：失败的稳定健康错误码，不能来自用户可控错误正文。 */
  failure?: ProviderHealthCode;
}): void => {
  for (const binding of Object.values(input.settings.capabilityBindingsById)) {
    if (
      (binding.domain !== 'ai' && binding.domain !== 'embedding') ||
      binding.providerId !== input.providerId ||
      binding.source !== 'byok' ||
      binding.credentialId !== input.credential.credentialId ||
      binding.secretsProfileId !== input.credential.secretsProfileId
    )
      continue;
    if (!input.failure && !Object.hasOwn(input.catalogs ?? {}, binding.domain))
      continue;
    const models = input.catalogs?.[binding.domain] ?? [];
    const reason =
      input.failure ??
      (models.includes(binding.modelId ?? '')
        ? undefined
        : models.length
          ? 'model_unavailable'
          : 'catalog_empty');
    input.settings.upsertCapabilityBinding?.({
      ...binding,
      validation: reason ? 'invalid' : 'valid',
      validationReason: reason,
    });
    const selection =
      input.settings.capabilitySelectionByDomain[binding.domain];
    const selected = selection
      ? input.settings.capabilityBindingsById[selection.bindingId]
      : undefined;
    // 中文：全局健康摘要只发布当前选择；未选中卡片由重验入口核对最新凭据后更新。
    if (selected?.bindingId !== binding.bindingId) continue;
    input.settings.setDomainProviderHealth(
      binding.domain,
      input.providerId,
      reason
        ? createInvalidProviderHealth(reason, 'byok')
        : createValidProviderHealth('byok')
    );
  }
};

const createHealthState = (
  code: ProviderHealthCode,
  source: SttProviderSource | null
): ProviderHealthState => ({
  status: 'invalid',
  code,
  source,
  canRevalidate: source === 'byok',
  canDelete: source === 'byok',
});

/** 中文：AI 与 Embedding 共用的模型目录校验结果；未发现目录时不推断模型失效。 */
export const resolveModelCatalogIssue = (input: {
  /** 中文：本次被检查 Binding 冻结的来源。 */
  source: ProviderSource | null;
  /** 中文：本次被检查 Binding 冻结的模型。 */
  selectedModel: string;
  /** 中文：来源目录；undefined 表示尚未发现，空数组表示已发现但无模型。 */
  availableModels?: readonly string[];
}): ProviderHealthState | null => {
  const model = input.selectedModel.trim();
  if (!model) {
    return createHealthState('model_missing', input.source);
  }
  if (input.availableModels === undefined) {
    return null;
  }
  if (input.availableModels.length === 0) {
    return createHealthState('catalog_empty', input.source);
  }
  if (!input.availableModels.includes(model)) {
    return createHealthState('model_unavailable', input.source);
  }
  return null;
};

export const createValidProviderHealth = (
  source: SttProviderSource | null
): ProviderHealthState => ({
  status: 'valid',
  code: null,
  source,
  canRevalidate: source === 'byok',
  canDelete: source === 'byok',
});

export const createInvalidProviderHealth = (
  code: ProviderHealthCode,
  source: SttProviderSource | null
): ProviderHealthState => createHealthState(code, source);

/** 中文：把路由选择的稳定失败原因归一成卡片和通知共用的能力健康状态。 */
export const resolveSelectionFailureHealth = (
  /** 中文：选择策略返回的原因，未知原因要求重新验证而非伪装成模型丢失。 */
  reason: string,
  /** 中文：用户本次明确操作的来源，不借用其他来源状态。 */
  source: ProviderSource | null
): ProviderHealthState => {
  const code: ProviderHealthCode =
    reason === 'credential_unavailable'
      ? 'credentials_missing'
      : reason === 'catalog_empty' ||
          reason === 'model_missing' ||
          reason === 'model_unavailable' ||
          reason === 'credentials_missing' ||
          reason === 'server_capability_removed' ||
          reason === 'service_unreachable' ||
          reason === 'catalog_refresh_failed' ||
          reason === 'validation_failed'
        ? reason
        : 'validation_required';
  return createHealthState(code, source);
};

/** 中文：文本与向量能力共享凭据验证事实，但分别检查自己的精确模型目录。 */
export type ModelProviderHealthInput = {
  /** 中文：当前卡片或正式绑定的来源。 */
  source: ProviderSource | null;
  /** 中文：用户明确选择的模型，不自动替换。 */
  selectedModel: string;
  /** 中文：当前来源和精确凭据的能力域目录；未知与已知空目录不同。 */
  availableModels?: string[];
  /** 中文：没有正式 Binding 的历史配置才使用的验证时间。 */
  lastValidatedAt: number | null | undefined;
  /** 中文：当前账户公开的 Server Provider。 */
  serverManagedProviders: string[];
  /** 中文：本次状态检查对应的 Provider。 */
  providerId: string;
  /** 中文：对应精确模型的正式 Binding；有绑定时不以 Provider 时间戳覆盖验证事实。 */
  binding?: CapabilityBinding;
  /** 中文：已有正式模型绑定，仅同 Provider、档案、凭据的有效 BYOK 能力能提供验证证据。 */
  credentialBindings?: readonly CapabilityBinding[];
};

/** 中文：只恢复缺验证事实的旧绑定，不覆盖鉴权失败或跨身份借用验证。 */
export const hasVerifiedModelCredential = (
  /** 中文：被检查的精确模型绑定。 */
  binding: CapabilityBinding,
  /** 中文：唯一绑定目录中的已有验证记录。 */
  bindings: readonly CapabilityBinding[] = []
): boolean => {
  if (
    binding.source !== 'byok' ||
    !binding.secretsProfileId ||
    !binding.credentialId
  )
    return false;
  if (
    binding.validation === 'invalid' &&
    binding.validationReason !== 'validation_required'
  )
    return false;
  return (
    binding.validation === 'valid' ||
    bindings.some(
      peer =>
        (peer.domain === 'ai' || peer.domain === 'embedding') &&
        peer.source === 'byok' &&
        peer.providerId === binding.providerId &&
        peer.secretsProfileId === binding.secretsProfileId &&
        peer.credentialId === binding.credentialId &&
        peer.validation === 'valid'
    )
  );
};

/** 中文：启动恢复和设置选择共用的模型能力健康策略，不写入路由或发起请求。 */
export const resolveModelProviderHealth = (
  input: ModelProviderHealthInput
): ProviderHealthState => {
  // 中文：实际探测失败优先于缓存目录；不能把连接失败解释成模型缺失。
  if (
    input.binding?.validation === 'invalid' &&
    [
      'service_unreachable',
      'catalog_refresh_failed',
      'validation_failed',
      'credentials_missing',
    ].includes(input.binding.validationReason ?? '')
  ) {
    return resolveSelectionFailureHealth(
      input.binding.validationReason ?? 'validation_failed',
      input.source
    );
  }
  if (input.source === 'server') {
    if (!input.serverManagedProviders.includes(input.providerId)) {
      return createHealthState('server_capability_removed', 'server');
    }
  }
  const catalogIssue = resolveModelCatalogIssue(input);
  if (catalogIssue) {
    return catalogIssue;
  }
  if (input.source === 'server') {
    return createValidProviderHealth('server');
  }
  if (input.binding) {
    const binding = input.binding;
    // 中文：旧失效绑定必须由已发现的当前模型目录和精确凭据验证共同恢复。
    const canRecover =
      binding.validation !== 'invalid' ||
      input.availableModels?.includes(input.selectedModel);
    return canRecover &&
      hasVerifiedModelCredential(binding, input.credentialBindings)
      ? createValidProviderHealth(input.source)
      : resolveSelectionFailureHealth(
          binding.validationReason ?? 'validation_required',
          input.source
        );
  }
  if (input.lastValidatedAt === null || input.lastValidatedAt === undefined) {
    return createHealthState('validation_required', input.source);
  }
  return createValidProviderHealth(input.source);
};

// 中文：两能力域使用同一策略函数，保留领域命名而不新增转发实现。
export {
  resolveModelProviderHealth as resolveAiProviderHealth,
  resolveModelProviderHealth as resolveEmbeddingProviderHealth,
};

/** 中文：在启动读取正式选择之前，修复有精确验证证据的旧缺验证状态；不改变选择身份。 */
export const reconcileSelectedModelValidation = (
  /** 中文：权威设置快照与现有健康写入口；不读取秘密或写入其他凭据。 */
  settings: Pick<
    import('renderer/store/settings/settingsStore.types').SettingsState,
    | 'capabilitySelectionByDomain'
    | 'capabilityBindingsById'
    | 'capabilityModelCatalogs'
    | 'setDomainProviderHealth'
  >
): void => {
  for (const domain of ['ai', 'embedding'] as const) {
    const selection = settings.capabilitySelectionByDomain[domain];
    const binding =
      selection && settings.capabilityBindingsById[selection.bindingId];
    if (
      !binding ||
      binding.validation !== 'invalid' ||
      binding.validationReason !== 'validation_required'
    )
      continue;
    const models = getCapabilityModelCatalogForBinding({
      catalogs: settings.capabilityModelCatalogs,
      binding,
    });
    if (
      models?.includes(binding.modelId ?? '') &&
      hasVerifiedModelCredential(
        binding,
        Object.values(settings.capabilityBindingsById)
      )
    ) {
      settings.setDomainProviderHealth(
        domain,
        binding.providerId,
        createValidProviderHealth('byok')
      );
    }
  }
};

export const resolveSttProviderHealth = (input: {
  /** 中文：STT 当前设置快照选择的来源。 */
  source: SttProviderSource | null;
  providerId: string;
  lastValidatedAt: number | null | undefined;
  serverManagedProviders: string[];
  hasCredentials: boolean;
}): ProviderHealthState => {
  if (input.source === 'server') {
    if (!input.serverManagedProviders.includes(input.providerId)) {
      return createHealthState('server_capability_removed', 'server');
    }
    return createValidProviderHealth('server');
  }
  if (input.source === 'local') {
    return createValidProviderHealth(input.source);
  }
  if (!input.hasCredentials) {
    return createHealthState('credentials_missing', input.source);
  }
  if (input.lastValidatedAt === null || input.lastValidatedAt === undefined) {
    return createHealthState('validation_required', input.source);
  }
  return createValidProviderHealth(input.source);
};

export const shouldKeepSelectedProviderVisible = <T extends string>(input: {
  selectedProvider: T | null;
  availableProviders: T[];
}): T[] => {
  if (!input.selectedProvider) {
    return input.availableProviders;
  }
  if (input.availableProviders.includes(input.selectedProvider)) {
    return input.availableProviders;
  }
  return [...input.availableProviders, input.selectedProvider];
};

export const applyProviderHealth = (input: {
  settings: {
    setDomainProviderHealth?: (
      domain: CapabilityDomain,
      providerId: string,
      value: ProviderHealthState | null
    ) => void;
  };
  domain: CapabilityDomain;
  providerId: string | null;
  health: ProviderHealthState | null;
}): void => {
  if (!input.providerId) {
    return;
  }
  input.settings.setDomainProviderHealth?.(
    input.domain,
    input.providerId,
    input.health
  );
};
