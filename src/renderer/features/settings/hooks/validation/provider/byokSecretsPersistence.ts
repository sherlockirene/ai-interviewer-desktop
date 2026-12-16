// BYOK secret persistence after the provider's validation succeeds.
export type ByokCredentialPersistenceOperation = 'create' | 'update';

export type PersistByokSecretResult =
  | { ok: true; skipped: boolean }
  | { ok: false; code: string };

const resolveByokSecretsApi = () =>
  typeof window === 'undefined' ? undefined : window.App?.byokSecrets;

const normalizePayload = (
  /** 中文：待加密保存的 Provider 凭据字段；该值不得写入普通设置或日志。 */
  payload: Record<string, string>
): Record<string, string> => {
  const normalized: Record<string, string> = {};
  for (const [field, value] of Object.entries(payload)) {
    const fieldName = field.trim();
    const normalizedValue = value.trim();
    if (fieldName && normalizedValue) {
      normalized[fieldName] = normalizedValue;
    }
  }
  return normalized;
};

/** 中文：在验证成功后按明确操作创建或更新一份安全凭据；无操作意图时不写入。 */
export const persistByokSecretAfterValidation = async (input: {
  /** 中文：安全存储中凭据所属的能力 Provider。 */
  providerId: string;
  /** 中文：验证成功后保存的完整凭据字段。 */
  secretPayload?: Record<string, string>;
  /** 中文：创建或更新所指向的稳定凭据 ID；不能从别名猜测更新目标。 */
  credentialId?: string;
  /** 中文：能力卡片展示的凭据别名，不用于身份识别。 */
  credentialLabel?: string;
  /** 中文：本次明确的持久化意图；缺省表示仅重新验证、不改密钥。 */
  operation?: ByokCredentialPersistenceOperation;
  /** 中文：编辑目标所在的安全配置档；仅更新操作必须提供且与当前档案一致。 */
  secretsProfileId?: string;
  /** 中文：测试可注入时间来源，生产默认使用当前时间。 */
  now?: () => number;
}): Promise<PersistByokSecretResult> => {
  if (!input.operation) {
    return { ok: true, skipped: true };
  }
  const secretsProfileId = input.secretsProfileId?.trim();
  if (!secretsProfileId) {
    return { ok: false, code: 'invalid_args' };
  }
  const credentialId = input.credentialId?.trim();
  if (!credentialId) {
    return { ok: false, code: 'invalid_args' };
  }

  const api = resolveByokSecretsApi();
  if (!api) {
    return { ok: false, code: 'api_unavailable' };
  }

  const normalizedPayload = normalizePayload(input.secretPayload ?? {});
  if (Object.keys(normalizedPayload).length === 0) {
    return { ok: false, code: 'empty_secret' };
  }

  const write =
    input.operation === 'create'
      ? api.createCredentialPayload
      : api.updateCredentialPayload;
  if (typeof write !== 'function') {
    return { ok: false, code: 'api_unavailable' };
  }

  try {
    await write(
      input.providerId,
      credentialId,
      normalizedPayload,
      {
        label: input.credentialLabel?.trim() || undefined,
        lastVerifiedAt: (input.now ?? (() => Date.now()))(),
      },
      secretsProfileId
    );
    return { ok: true, skipped: false };
  } catch (error) {
    const code =
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      typeof (error as { code?: unknown }).code === 'string'
        ? (error as { code: string }).code
        : 'io_error';
    return { ok: false, code };
  }
};
