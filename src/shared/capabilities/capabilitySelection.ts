/** 中文：应用支持的能力域；选择和验证都必须落在明确的能力域内。 */
export type CapabilityDomain = 'ai' | 'embedding' | 'stt' | 'ocr' | 'tts';

/** 中文：能力资源来源；byok 和 server 的计费边界由此字段决定。 */
export type CapabilitySource = 'byok' | 'server' | 'local';

/** 中文：能力绑定最近一次 Service 验证结果。 */
export type CapabilityValidationStatus = 'valid' | 'invalid' | 'unknown';

export type CapabilityBinding = {
  /** 中文：Provider、Service、来源和凭据组合的稳定 ID。 */
  bindingId: string;
  /** 中文：该绑定所属的能力域。 */
  domain: CapabilityDomain;
  /** 中文：提供该 Service 的 Provider 标识。 */
  providerId: string;
  /** 中文：Provider 下具体可执行的 Service 标识。 */
  serviceId: string;
  /** 中文：该 Service 使用的资源来源。 */
  source: CapabilitySource;
  /** 中文：BYOK 密钥所在的安全存储档案；所有能力域都冻结同一含义。 */
  secretsProfileId?: string;
  /** 中文：BYOK 安全存储中本次绑定使用的具体凭据 ID，不含密钥明文。 */
  credentialId?: string;
  /** 中文：模型型能力使用的模型标识；STT 等非模型能力可以为空。 */
  modelId?: string;
  /** 中文：该 Service 的独立验证状态，不能由同 Provider 其他 Service 推断。 */
  validation: CapabilityValidationStatus;
  /** 中文：验证失败或不可用时使用的稳定诊断原因码。 */
  validationReason?: string;
  /** 中文：该精确能力绑定最近一次主动验证成功的时间。 */
  lastVerifiedAt?: number;
};

export type CapabilitySelection = {
  /** 中文：当前选择所属的能力域。 */
  domain: CapabilityDomain;
  /** 中文：指向一个已验证且可执行的 CapabilityBinding。 */
  bindingId: string;
  /** 中文：模型型能力选中的模型；非模型型能力为空。 */
  modelId?: string;
};

export type CapabilityBindingIdentityInput = Pick<
  CapabilityBinding,
  'domain' | 'providerId' | 'serviceId' | 'source'
> &
  Pick<CapabilityBinding, 'secretsProfileId' | 'credentialId' | 'modelId'>;

/**
 * 中文：按统一身份规则创建一条已验证的能力绑定。
 *
 * 设置层的验证入口和能力卡片都应提交完整 Binding；公共代码只负责
 * 组装通用数据，不根据 Provider 名称猜 Service 或来源。
 *
 * @param input 中文：能力域、Provider、Service、来源、凭据和模型信息。
 */
export const createCapabilityBinding = (input: {
  /** 中文：本次绑定所属的能力域。 */
  domain: CapabilityDomain;
  /** 中文：提供该能力的 Provider 标识。 */
  providerId: string;
  /** 中文：Provider 下独立验证的 Service 标识。 */
  serviceId: string;
  /** 中文：能力来源及计费边界。 */
  source: CapabilitySource;
  /** 中文：BYOK 密钥所在的安全存储档案；local/server 不应填写。 */
  secretsProfileId?: string;
  /** 中文：安全存储内被设置明确选中的凭据 ID；不传入密钥明文。 */
  credentialId?: string;
  /** 中文：模型型能力选中的模型；STT/OCR 等非模型能力为空。 */
  modelId?: string;
  /** 中文：该 Service 最近一次验证结果。 */
  validation: CapabilityValidationStatus;
  /** 中文：验证失败或不可用时的稳定诊断原因。 */
  validationReason?: string;
}): CapabilityBinding => {
  const bindingId = createCapabilityBindingId(input);
  return {
    bindingId,
    domain: input.domain,
    providerId: input.providerId,
    serviceId: input.serviceId,
    source: input.source,
    ...(input.secretsProfileId
      ? { secretsProfileId: input.secretsProfileId }
      : {}),
    ...(input.credentialId ? { credentialId: input.credentialId } : {}),
    ...(input.modelId ? { modelId: input.modelId } : {}),
    validation: input.validation,
    ...(input.validationReason
      ? { validationReason: input.validationReason }
      : {}),
  };
};

const normalizeIdentityPart = (value: string | undefined): string =>
  encodeURIComponent(value?.trim() ?? '');

/**
 * 中文：生成完整能力绑定的稳定身份，确保不同 BYOK 凭据不会互相覆盖。
 *
 * @param input 中文：组成绑定身份的能力域、Provider、Service、来源、凭据和模型。
 */
export const createCapabilityBindingId = (
  input: CapabilityBindingIdentityInput
): string => {
  const parts = [
    input.domain,
    input.providerId,
    input.serviceId,
    input.source,
    input.secretsProfileId ?? '',
  ];
  if (input.credentialId) {
    parts.push(input.credentialId);
  }
  parts.push(input.modelId ?? '');
  return parts.map(normalizeIdentityPart).join(':');
};

/**
 * 中文：判断绑定是否可以被能力选择引用；这里只做纯契约校验，不读取设置或调用网络。
 *
 * @param binding 中文：待判断的完整能力绑定。
 */
export const isCapabilityBindingUsable = (
  binding: CapabilityBinding | null | undefined
): boolean => {
  if (!binding) {
    return false;
  }
  if (
    !binding.bindingId.trim() ||
    !binding.domain ||
    !binding.providerId.trim() ||
    !binding.serviceId.trim() ||
    binding.validation !== 'valid'
  ) {
    return false;
  }
  if (binding.source === 'byok') {
    return Boolean(
      binding.secretsProfileId?.trim() && binding.credentialId?.trim()
    );
  }
  return !binding.secretsProfileId?.trim() && !binding.credentialId?.trim();
};

/** 中文：设置可记录完整的异常模型路由；可选择不代表可执行，STT/OCR 保持原验证契约。 */
export const isCapabilityBindingSelectable = (
  /** 中文：用户明确要求保存为当前选择的非敏感绑定。 */
  binding: CapabilityBinding | null | undefined
): boolean =>
  isCapabilityBindingUsable(binding) ||
  Boolean(
    binding &&
      (binding.domain === 'ai' || binding.domain === 'embedding') &&
      binding.modelId?.trim() &&
      isCapabilityBindingUsable({ ...binding, validation: 'valid' })
  );

/**
 * 中文：在已验证绑定中解析指定 Provider/source 的可执行 Service。
 *
 * @param input 中文：候选绑定、能力域、Provider、来源和当前偏好的 Service。
 */
export const findUsableCapabilityBinding = (input: {
  /** 中文：设置单例当前保存的全部能力绑定。 */
  bindings: readonly CapabilityBinding[];
  /** 中文：本次解析所属的能力域。 */
  domain: CapabilityDomain;
  /** 中文：候选绑定所属的 Provider。 */
  providerId: string;
  /** 中文：候选绑定使用的资源来源。 */
  source: CapabilitySource;
  /** 中文：当前设置偏好的 Service；不存在时按绑定稳定顺序取首项。 */
  preferredServiceId?: string | null;
}): CapabilityBinding | null => {
  const candidates = input.bindings.filter(
    binding =>
      binding.domain === input.domain &&
      binding.providerId === input.providerId &&
      binding.source === input.source &&
      isCapabilityBindingUsable(binding)
  );
  return (
    candidates.find(
      binding => binding.serviceId === input.preferredServiceId
    ) ??
    candidates[0] ??
    null
  );
};

/**
 * 中文：判断选择是否指向同能力域内可执行的绑定；不允许缺失绑定时猜默认能力。
 *
 * @param selection 中文：设置层保存的完整能力选择。
 * @param bindings 中文：当前能力域可见的绑定列表。
 */
export const isCapabilitySelectionUsable = (
  selection: CapabilitySelection | null | undefined,
  bindings: readonly CapabilityBinding[]
): boolean => {
  if (!selection?.bindingId.trim()) {
    return false;
  }
  const binding = bindings.find(
    item =>
      item.bindingId === selection.bindingId && item.domain === selection.domain
  );
  if (!binding || !isCapabilityBindingUsable(binding)) {
    return false;
  }
  return !selection.modelId || selection.modelId.trim() === binding.modelId;
};

/**
 * 中文：解析 Selection 当前引用的可执行 Binding。
 *
 * 选择状态只能引用同一能力域内且已验证的绑定；调用方不需要再次复制
 * “查找、校验、同域检查”的组合逻辑。
 *
 * @param selection 中文：设置层冻结的完整能力选择。
 * @param bindings 中文：设置单例中可见的能力绑定列表。
 */
export const resolveCapabilitySelectionBinding = (
  selection: CapabilitySelection | null | undefined,
  bindings: readonly CapabilityBinding[]
): CapabilityBinding | null => {
  if (!isCapabilitySelectionUsable(selection, bindings)) {
    return null;
  }
  return (
    bindings.find(
      binding =>
        binding.bindingId === selection?.bindingId &&
        binding.domain === selection.domain
    ) ?? null
  );
};
