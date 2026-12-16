import type {
  ByokAddFieldBindingKey,
  ByokAddProviderId,
} from 'renderer/features/settings/model/settingsProviderUiRegistry';
import {
  getByokAddProviderFieldBindings,
  getByokAddProviderFields,
  getByokAddProviderValidateConfig,
  listByokAddGenericAiProviderIds,
} from 'renderer/features/settings/model/settingsProviderUiRegistry';
// BYOK add flow helpers for settings core orchestrator.
import type { AppErrorCode } from 'shared/appError';
import type { SttProviderId } from 'shared/stt/types';
import type { ByokCredentialPersistenceOperation } from '../../validation/provider/byokSecretsPersistence';

export type { ByokAddProviderId } from 'renderer/features/settings/model/settingsProviderUiRegistry';
export type { ByokAddFieldBindingKey } from 'renderer/features/settings/model/settingsProviderUiRegistry';

type ByokRuntimeConfigOverride = Partial<
  Record<
    ByokAddProviderId,
    Partial<{ apiKey: string; baseUrl: string; model: string }>
  >
>;

type ByokValidateOverrides = {
  configOverride?: ByokRuntimeConfigOverride;
  secretPayloadOverride?: Record<string, string>;
  onValidateOk?: () => void;
};

/**
 * Build BYOK validate overrides from manifest-derived field configuration.
 * This eliminates the need for handwritten switch-case for each provider.
 */
const buildByokValidateOverrides = (): Partial<
  Record<
    ByokAddProviderId,
    (input: {
      fieldValues: Partial<Record<ByokAddFieldBindingKey, string>>;
      onApplyOpenAiByok: () => void;
      onApplyVolcengineByok: () => void;
      onApplyAliyunByok: () => void;
    }) => ByokValidateOverrides
  >
> => {
  const overrides: Partial<
    Record<
      ByokAddProviderId,
      (input: {
        fieldValues: Partial<Record<ByokAddFieldBindingKey, string>>;
        onApplyOpenAiByok: () => void;
        onApplyVolcengineByok: () => void;
        onApplyAliyunByok: () => void;
      }) => ByokValidateOverrides
    >
  > = {};

  for (const providerId of listByokAddGenericAiProviderIds()) {
    const fields = getByokAddProviderFields(providerId);

    overrides[providerId] = input => {
      const configOverride: ByokRuntimeConfigOverride = {};
      const secretPayloadOverride: Record<string, string> = {};

      // Build config override from fields
      if (fields.includes('apiKey')) {
        const apiKeyValue = input.fieldValues[`${providerId}.apiKey`] ?? '';
        configOverride[providerId] = {
          ...configOverride[providerId],
          apiKey: apiKeyValue,
        };
        secretPayloadOverride.apiKey = apiKeyValue;
      }
      if (fields.includes('baseUrl')) {
        const baseUrlValue = input.fieldValues[`${providerId}.baseUrl`] ?? '';
        configOverride[providerId] = {
          ...configOverride[providerId],
          baseUrl: baseUrlValue,
        };
      }
      if (fields.includes('secretId')) {
        const secretIdValue =
          input.fieldValues[
            `${providerId}.secretId` as ByokAddFieldBindingKey
          ] ?? input.fieldValues['tencent.secretId'];
        if (secretIdValue) {
          secretPayloadOverride.secretId = secretIdValue;
        }
      }
      if (fields.includes('secretKey')) {
        const secretKeyValue =
          input.fieldValues[
            `${providerId}.secretKey` as ByokAddFieldBindingKey
          ] ?? input.fieldValues['tencent.secretKey'];
        if (secretKeyValue) {
          secretPayloadOverride.secretKey = secretKeyValue;
        }
      }

      const onValidateOkMap: Partial<Record<ByokAddProviderId, () => void>> = {
        openai: input.onApplyOpenAiByok,
        volcengine: input.onApplyVolcengineByok,
        aliyun: input.onApplyAliyunByok,
      };
      const onValidateOk = onValidateOkMap[providerId];

      return {
        configOverride,
        secretPayloadOverride,
        onValidateOk,
      };
    };
  }

  return overrides;
};

const BYOK_VALIDATE_OVERRIDES = buildByokValidateOverrides();

/** 中文：生成不含用户别名的唯一凭据 ID，避免新增误命中旧记录。 */
export const createByokCredentialId = (
  /** 中文：UUID 来源可在测试中替换，生产使用平台安全随机源。 */
  randomUUID: () => string = () => globalThis.crypto.randomUUID()
): string => `credential-${randomUUID()}`;

export const resolveByokAddErrorMessage = (input: {
  messageMap: Record<string, string>;
  code?: string;
  reason?: string;
}): string => {
  if (input.reason) {
    return (
      input.messageMap[input.reason] ??
      input.messageMap[input.code ?? 'retryable']
    );
  }
  return (
    input.messageMap[input.code ?? 'retryable'] ?? input.messageMap.retryable
  );
};

export const submitByokAdd = async (input: {
  provider: ByokAddProviderId;
  label: string;
  fieldValues: Partial<Record<ByokAddFieldBindingKey, string>>;
  validateSttProviderById: (
    providerId: SttProviderId,
    options?: {
      /** 中文：新增或编辑后需写入安全凭据档案的稳定 ID。 */
      credentialId?: string;
      /** 中文：本次表单是创建新档案还是更新精确命中的档案。 */
      operation?: ByokCredentialPersistenceOperation;
      /** 中文：编辑时冻结的安全存储配置档 ID，禁止随当前档案变化而改写目标。 */
      secretsProfileId?: string;
      /** 中文：设置卡片展示的凭据别名。 */
      credentialLabel?: string;
      /** 中文：本次验证的明文草稿，只传给验证与安全存储边界。 */
      credentialValues?: Readonly<Record<string, unknown>>;
    }
  ) => Promise<{ ok: boolean; errorCode?: string; errorReason?: string }>;
  validateOllama: (options: {
    persistMeta?: {
      /** 中文：本次显式创建或更新凭据。 */
      operation?: ByokCredentialPersistenceOperation;
      /** 中文：目标安全凭据稳定 ID。 */
      credentialId?: string;
      /** 中文：编辑时冻结的安全存储配置档 ID。 */
      secretsProfileId?: string;
      /** 中文：能力卡片展示别名。 */
      label?: string;
    };
    persistByok?: boolean;
    configOverride?: {
      ollama?: {
        apiKey?: string;
        baseUrl?: string;
      };
    };
    secretPayloadOverride?: Record<string, string>;
  }) => Promise<{ ok: boolean; errorCode?: AppErrorCode }>;
  validateProvider: (
    providerId: ByokAddProviderId,
    options: {
      persistMeta?: {
        /** 中文：本次显式创建或更新凭据。 */
        operation?: ByokCredentialPersistenceOperation;
        /** 中文：目标安全凭据稳定 ID。 */
        credentialId?: string;
        /** 中文：编辑时冻结的安全存储配置档 ID。 */
        secretsProfileId?: string;
        /** 中文：能力卡片展示别名。 */
        label?: string;
      };
      persistByok: boolean;
    }
  ) => Promise<{ ok: boolean; errorCode?: AppErrorCode }>;
  onPersistSuccess: () => void;
  /** 中文：编辑既有档案时沿用其精确凭据 ID，不按别名创建新档案。 */
  editingCredentialId?: string | null;
  /** 中文：编辑既有档案时沿用读取时冻结的安全存储配置档 ID。 */
  editingSecretsProfileId?: string | null;
  /** 中文：本次新增提交开始时冻结的安全存储配置档 ID。 */
  secretsProfileId: string;
  /** 中文：测试可注入 ID 工厂；生产使用安全随机 UUID。 */
  createCredentialId?: () => string;
  onApplyOllamaByok: () => void;
  onApplyOpenAiByok: () => void;
  onApplyVolcengineByok: () => void;
  onApplyAliyunByok: () => void;
  resolveErrorMessage: (code?: string, reason?: string) => string;
}): Promise<
  | {
      ok: true;
      /** 中文：本次验证并保存的精确凭据 ID。 */
      credentialId: string;
      /** 中文：提交开始时冻结的安全存储档案 ID。 */
      secretsProfileId: string;
    }
  | { ok: false; message: string }
> => {
  const operation: ByokCredentialPersistenceOperation =
    input.editingCredentialId ? 'update' : 'create';
  if (operation === 'update' && !input.editingSecretsProfileId) {
    return {
      ok: false,
      message: input.resolveErrorMessage('saved_credential_unavailable'),
    };
  }
  const secretsProfileId =
    operation === 'update'
      ? input.editingSecretsProfileId?.trim()
      : input.secretsProfileId.trim();
  if (!secretsProfileId) {
    return {
      ok: false,
      message: input.resolveErrorMessage('saved_credential_unavailable'),
    };
  }
  const persistMeta = {
    operation,
    credentialId:
      input.editingCredentialId ??
      (input.createCredentialId ?? createByokCredentialId)(),
    label: input.label.trim() || undefined,
    secretsProfileId,
  };

  const validateConfig = getByokAddProviderValidateConfig(input.provider);
  if (validateConfig.type === 'stt') {
    const credentialValues = Object.fromEntries(
      getByokAddProviderFieldBindings(input.provider).map(fieldBinding => [
        fieldBinding.field,
        input.fieldValues[fieldBinding.bindingKey] ?? '',
      ])
    );
    const result = await input.validateSttProviderById(
      validateConfig.providerId as SttProviderId,
      /** 中文：一次表单提交产生一个可区分的凭据档案，供多个 Service 绑定复用。 */
      {
        credentialId: input.editingCredentialId ?? persistMeta.credentialId,
        credentialLabel: persistMeta.label,
        operation,
        ...(persistMeta.secretsProfileId
          ? { secretsProfileId: persistMeta.secretsProfileId }
          : {}),
        credentialValues,
      }
    );
    if (result.ok) {
      input.onPersistSuccess();
      return {
        ok: true,
        credentialId: persistMeta.credentialId,
        secretsProfileId,
      };
    }
    return {
      ok: false as const,
      message: input.resolveErrorMessage(result.errorCode, result.errorReason),
    };
  }
  // For AI providers, providerId in validate config is the same as the BYOK provider ID
  const aiProviderId = validateConfig.providerId as ByokAddProviderId;
  if (validateConfig.type === 'ollama_with_models') {
    const ollamaModelResult = await input.validateOllama({
      persistMeta,
      persistByok: true,
      configOverride: {
        ollama: {
          apiKey: input.fieldValues['ollama.apiKey'] ?? '',
          baseUrl: input.fieldValues['ollama.baseUrl'] ?? '',
        },
      },
      secretPayloadOverride: {
        apiKey: input.fieldValues['ollama.apiKey'] ?? '',
        baseUrl: input.fieldValues['ollama.baseUrl'] ?? '',
      },
    });
    if (!ollamaModelResult.ok) {
      return {
        ok: false,
        message: input.resolveErrorMessage(ollamaModelResult.errorCode),
      };
    }
    if (operation === 'create') {
      input.onApplyOllamaByok();
    }
    input.onPersistSuccess();
    return {
      ok: true,
      credentialId: persistMeta.credentialId,
      secretsProfileId,
    };
  }
  const validateOptions: {
    persistMeta?: {
      /** 中文：精确凭据 ID；编辑原档案，新增则创建新凭据。 */
      credentialId?: string;
      /** 中文：不参与身份匹配的展示别名。 */
      label?: string;
      /** 中文：本次提交冻结的安全存储档案。 */
      secretsProfileId?: string;
      /** 中文：本次明确创建或更新安全存储记录。 */
      operation?: ByokCredentialPersistenceOperation;
    };
    persistByok: boolean;
    configOverride?: ByokRuntimeConfigOverride;
    secretPayloadOverride?: Record<string, string>;
  } = {
    persistMeta,
    persistByok: true,
  };
  const resolveOverrides = BYOK_VALIDATE_OVERRIDES[aiProviderId];
  const resolvedOverrides = resolveOverrides
    ? resolveOverrides({
        fieldValues: input.fieldValues,
        onApplyOpenAiByok: input.onApplyOpenAiByok,
        onApplyVolcengineByok: input.onApplyVolcengineByok,
        onApplyAliyunByok: input.onApplyAliyunByok,
      })
    : undefined;
  if (resolvedOverrides?.configOverride) {
    validateOptions.configOverride = resolvedOverrides.configOverride;
  }
  if (resolvedOverrides?.secretPayloadOverride) {
    validateOptions.secretPayloadOverride =
      resolvedOverrides.secretPayloadOverride;
  }
  const result = await input.validateProvider(aiProviderId, validateOptions);
  if (result.ok) {
    if (operation === 'create') {
      resolvedOverrides?.onValidateOk?.();
    }
    input.onPersistSuccess();
    return {
      ok: true,
      credentialId: persistMeta.credentialId,
      secretsProfileId,
    };
  }
  return {
    ok: false,
    message: input.resolveErrorMessage(result.errorCode),
  };
};
