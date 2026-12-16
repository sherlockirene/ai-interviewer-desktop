import {
  type CapabilityBinding,
  type CapabilityDomain,
  type CapabilitySelection,
  type CapabilitySource,
  createCapabilityBinding,
  createCapabilityBindingId,
  isCapabilityBindingUsable,
} from './capabilitySelection';

/** 中文：设置快照中旧版/新版 Binding 混存时接受的迁移输入形状。 */
export type LegacyCapabilityBindingReference = {
  /** 中文：旧设置索引中的 Binding ID。 */
  bindingId: string;
  /** 中文：旧 Binding 所属能力域。 */
  domain: CapabilityDomain;
  /** 中文：凭据对应的 Provider。 */
  providerId: string;
  /** 中文：Provider 下具体 Service。 */
  serviceId: string;
  /** 中文：旧 Binding 记录的 BYOK、Server 或 local 来源。 */
  source: CapabilitySource;
  /** 中文：新契约冻结的真实安全存储档案 ID。 */
  secretsProfileId?: string;
  /** 中文：绑定到的具体安全凭据 ID。 */
  credentialId?: string;
  /** 中文：旧版误复用为安全档案引用或 STT 合成引用的字段。 */
  credentialProfileId?: string;
  /** 中文：模型型能力对应模型。 */
  modelId?: string;
  /** 中文：旧 Binding 的最近验证结果。 */
  validation: 'valid' | 'invalid' | 'unknown';
  /** 中文：旧 Binding 的稳定失效原因。 */
  validationReason?: string;
};

/** 中文：已持久化 Binding 的一次性凭据身份迁移输入。 */
export type LegacyCapabilityBindingMigrationInput = {
  /** 中文：混合存储的旧/新 Binding 索引。 */
  bindingsById: Record<string, LegacyCapabilityBindingReference>;
  /** 中文：按能力域保存的正式选择。 */
  selectionByDomain: Partial<Record<CapabilityDomain, CapabilitySelection>>;
  /** 中文：按任务保存的正式选择；只包含 AI 任务。 */
  selectionByTask: Partial<Record<string, CapabilitySelection>>;
  /** 中文：旧 STT Binding 未冻结安全档案时，迁移时唯一可用的持久化档案。 */
  byokActiveProfileId: string;
  /** 中文：安全存储摘要已确认、按旧 Binding ID 对应的凭据 ID。 */
  resolvedCredentialIdsByBindingId?: Readonly<Record<string, string>>;
};

/** 中文：统一 Binding 字段后返回重建的索引和已更新的正式选择。 */
export type MigratedCapabilityBindingReferences = {
  /** 中文：已移除旧字段并按新身份重建 ID 的 Binding 索引。 */
  bindingsById: Record<string, CapabilityBinding>;
  /** 中文：仍指向有效 Binding 的能力域选择。 */
  selectionByDomain: Partial<Record<CapabilityDomain, CapabilitySelection>>;
  /** 中文：仍指向有效 Binding 的 AI 任务选择。 */
  selectionByTask: Partial<Record<string, CapabilitySelection>>;
};

/** 中文：从旧 STT 合成引用中提取原凭据 ID；仅允许精确 Provider 前缀。 */
/** 中文：从旧 STT 合成引用中提取凭据 ID，仅供一次性迁移边界使用。 */
export const extractLegacySttCredentialId = (
  providerId: string,
  reference: string | undefined
): string | undefined => {
  const prefix = `byok:${providerId}:`;
  if (!reference?.startsWith(prefix)) {
    return undefined;
  }
  const credentialId = reference.slice(prefix.length).trim();
  return credentialId || undefined;
};

/** 中文：一次性把旧绑定凭据身份改写为“真实安全档案 ID + 凭据 ID”。 */
export const migrateLegacyCapabilityBindingReferences = (
  /** 中文：旧持久化 Binding、其正式选择和迁移时的账户档案快照。 */
  input: LegacyCapabilityBindingMigrationInput
): MigratedCapabilityBindingReferences => {
  const bindingsById: Record<string, CapabilityBinding> = {};
  const migratedByOldId = new Map<string, CapabilityBinding>();
  const activeSecretsProfileId = input.byokActiveProfileId.trim() || 'default';

  for (const [oldBindingId, legacyBinding] of Object.entries(
    input.bindingsById
  )) {
    const isByok = legacyBinding.source === 'byok';
    const credentialId = isByok
      ? legacyBinding.credentialId?.trim() ||
        input.resolvedCredentialIdsByBindingId?.[oldBindingId]?.trim() ||
        (legacyBinding.domain === 'stt'
          ? extractLegacySttCredentialId(
              legacyBinding.providerId,
              legacyBinding.credentialProfileId
            )
          : undefined)
      : undefined;
    const secretsProfileId = isByok
      ? legacyBinding.secretsProfileId?.trim() ||
        (legacyBinding.domain === 'stt'
          ? activeSecretsProfileId
          : legacyBinding.credentialProfileId?.trim() || activeSecretsProfileId)
      : undefined;
    const completeByokIdentity =
      !isByok || Boolean(secretsProfileId && credentialId);
    const binding = createCapabilityBinding({
      domain: legacyBinding.domain,
      providerId: legacyBinding.providerId,
      serviceId: legacyBinding.serviceId,
      source: legacyBinding.source,
      secretsProfileId,
      credentialId,
      modelId: legacyBinding.modelId,
      validation:
        completeByokIdentity && legacyBinding.validation === 'valid'
          ? 'valid'
          : isByok && !completeByokIdentity
            ? 'invalid'
            : legacyBinding.validation,
      validationReason: completeByokIdentity
        ? legacyBinding.validationReason
        : 'frozen_credential_reference_missing',
    });
    bindingsById[binding.bindingId] = binding;
    migratedByOldId.set(oldBindingId, binding);
  }

  const remapSelections = <TKey extends string>(
    selections: Partial<Record<TKey, CapabilitySelection>>
  ): Partial<Record<TKey, CapabilitySelection>> => {
    const next: Partial<Record<TKey, CapabilitySelection>> = {};
    for (const [key, selection] of Object.entries(selections) as Array<
      [TKey, CapabilitySelection | undefined]
    >) {
      if (!selection) {
        continue;
      }
      const binding = migratedByOldId.get(selection.bindingId);
      if (!binding || !isCapabilityBindingUsable(binding)) {
        continue;
      }
      next[key] = { ...selection, bindingId: binding.bindingId };
    }
    return next;
  };

  return {
    bindingsById,
    selectionByDomain: remapSelections(input.selectionByDomain),
    selectionByTask: remapSelections(input.selectionByTask),
  };
};

/** 中文：迁移所需的旧版设置字段；只在一次性迁移入口读取。 */
export type LegacyCapabilitySelectionSnapshot = {
  /** 中文：旧版每个能力域选中的 Provider。 */
  selectedProviderByDomain?: Partial<Record<CapabilityDomain, string | null>>;
  /** 中文：旧版每个 Provider 下选中的 Service。 */
  selectedServiceByDomain?: Partial<
    Record<CapabilityDomain, Record<string, string>>
  >;
  /** 中文：旧版每个 Provider 的能力来源。 */
  providerSourceByDomain?: Partial<
    Record<CapabilityDomain, Record<string, CapabilitySource>>
  >;
  /** 中文：旧版每个 Provider 当前选中的模型。 */
  selectedModelByDomain?: Partial<
    Record<CapabilityDomain, Record<string, string>>
  >;
  /** 中文：旧版设置确认已经可用的 Provider；只用于一次性恢复正式 Binding。 */
  availableProvidersByDomain?: Partial<
    Record<CapabilityDomain, readonly string[]>
  >;
  /** 中文：旧版每个 Provider 的健康状态摘要。 */
  providerHealthByDomain?: Partial<
    Record<CapabilityDomain, Record<string, { status: 'valid' | 'invalid' }>>
  >;
  /** 中文：旧版活动 BYOK 档案标识；没有时使用 default。 */
  byokActiveProfileId?: string;
  /** 中文：迁移入口明确提供的领域默认 Service；不允许执行层使用该字段猜路由。 */
  defaultServiceIdByDomain?: Partial<Record<CapabilityDomain, string>>;
};

/** 中文：一次性迁移生成的新能力状态，不包含明文凭据。 */
export type MigratedCapabilitySelectionState = {
  /** 中文：按绑定 ID 保存的 Service 独立验证结果。 */
  capabilityBindingsById: Record<string, CapabilityBinding>;
  /** 中文：只恢复明确有效的完整选择。 */
  capabilitySelectionByDomain: Partial<
    Record<CapabilityDomain, CapabilitySelection>
  >;
};

const CAPABILITY_DOMAINS: readonly CapabilityDomain[] = [
  'ai',
  'embedding',
  'stt',
  'ocr',
  'tts',
];

/**
 * 中文：把旧版平行选择字段转换为新的能力绑定状态。
 *
 * @param input 中文：旧版持久化设置的选择、来源、健康状态和模型字段。
 */
export const migrateLegacyCapabilitySelectionState = (
  input: LegacyCapabilitySelectionSnapshot
): MigratedCapabilitySelectionState => {
  const result: MigratedCapabilitySelectionState = {
    capabilityBindingsById: {},
    capabilitySelectionByDomain: {},
  };

  for (const domain of CAPABILITY_DOMAINS) {
    const providerId = input.selectedProviderByDomain?.[domain]?.trim();
    if (!providerId) {
      continue;
    }

    const serviceId =
      input.selectedServiceByDomain?.[domain]?.[providerId]?.trim() ||
      input.defaultServiceIdByDomain?.[domain]?.trim();
    if (!serviceId) {
      continue;
    }

    const source = input.providerSourceByDomain?.[domain]?.[providerId];
    if (!source) {
      continue;
    }

    const secretsProfileId =
      source === 'byok'
        ? input.byokActiveProfileId?.trim() || 'default'
        : undefined;
    const modelId = input.selectedModelByDomain?.[domain]?.[providerId]?.trim();
    const health = input.providerHealthByDomain?.[domain]?.[providerId];
    const isListedAsAvailable =
      input.availableProvidersByDomain?.[domain]?.includes(providerId);
    const legacyValidation =
      source === 'local' || health?.status === 'valid' || isListedAsAvailable
        ? 'valid'
        : health?.status === 'invalid'
          ? 'invalid'
          : 'unknown';
    // 中文：最旧快照没有可恢复的凭据 ID，BYOK 不得迁移成可执行状态。
    const validation = source === 'byok' ? 'invalid' : legacyValidation;
    const bindingId = createCapabilityBindingId({
      domain,
      providerId,
      serviceId,
      source,
      secretsProfileId,
      modelId,
    });
    const binding: CapabilityBinding = {
      bindingId,
      domain,
      providerId,
      serviceId,
      source,
      ...(secretsProfileId ? { secretsProfileId } : {}),
      ...(modelId ? { modelId } : {}),
      validation,
      ...(source === 'byok'
        ? { validationReason: 'frozen_credential_reference_missing' }
        : {}),
    };
    result.capabilityBindingsById[bindingId] = binding;

    if (validation === 'valid') {
      result.capabilitySelectionByDomain[domain] = {
        domain,
        bindingId,
        ...(modelId ? { modelId } : {}),
      };
    }
  }

  return result;
};
