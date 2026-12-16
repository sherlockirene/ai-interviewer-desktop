// BYOK-focused derivation and handlers for settings provider UI registry.
import type { AiProviderId, BuiltinAiProviderId } from 'shared/ai/types';
import {
  BUILTIN_AI_PROVIDER_MANIFEST_LIST,
  NON_AI_PROVIDER_MANIFEST_LIST,
  type NonAiProviderId,
  resolveBuiltinAiProviderManifest,
  resolveNonAiProviderManifest,
} from 'shared/providers';
import {
  type ByokAddFieldBindingKey,
  type ByokAddFieldLabelDictionary,
  type ByokAddFieldLabelToken,
  type ByokAddFieldValueBag,
  type ByokAddProviderFieldBinding,
  createProviderUiArtifactsFromManifests,
} from './settingsProviderUiRegistry.shared';

/**
 * ByokAddProviderId: derived from manifest.ui.byokAdd presence.
 * Includes AI providers with byokAdd capability + non-AI BYOK providers.
 */
export type ByokAddProviderId = AiProviderId | NonAiProviderId;

/**
 * AI providers that support BYOK add.
 * 当前使用开放型 AiProviderId，避免与运行时派生列表形成类型环。
 */
export type ExtractByokAddAiProviderId = AiProviderId;

export type ByokAddProviderRegistryEntry = {
  id: ByokAddProviderId;
  requiredFields: readonly (
    | 'apiKey'
    | 'baseUrl'
    | 'appId'
    | 'secretId'
    | 'secretKey'
  )[];
  fieldBindings: readonly ByokAddProviderFieldBinding[];
  validate:
    | { type: 'ai'; providerId: AiProviderId }
    | { type: 'ollama_with_models'; providerId: 'ollama' }
    | { type: 'stt'; providerId: NonAiProviderId };
};

export type ByokAddProviderField =
  ByokAddProviderRegistryEntry['requiredFields'][number];

/** 中文：所有能力卡片共用同一份精确凭据身份，不再按能力域改变字段语义。 */
export type ByokCredentialEditTarget = {
  /** 中文：发起编辑的能力域。 */
  domain: 'ai' | 'embedding' | 'stt' | 'tts';
  /** 中文：能力 Provider 标识。 */
  providerId: ByokAddProviderId;
  /** 中文：Binding 冻结的安全存储配置档 ID。 */
  secretsProfileId: string;
  /** 中文：Binding 冻结的安全存储凭据 ID。 */
  credentialId: string;
  /** 中文：用户给该凭据设置的展示别名。 */
  displayName?: string;
};

const BUILTIN_PROVIDER_UI_ARTIFACTS = createProviderUiArtifactsFromManifests(
  BUILTIN_AI_PROVIDER_MANIFEST_LIST
);

const NON_AI_PROVIDER_UI_ARTIFACTS = createProviderUiArtifactsFromManifests(
  NON_AI_PROVIDER_MANIFEST_LIST
);

const AI_BYOK_ADD_PROVIDER_IDS =
  BUILTIN_PROVIDER_UI_ARTIFACTS.byokAddProviderIds as ExtractByokAddAiProviderId[];

const BYOK_ADD_PROVIDER_ORDER: readonly ByokAddProviderId[] = [
  ...AI_BYOK_ADD_PROVIDER_IDS,
  ...NON_AI_PROVIDER_UI_ARTIFACTS.byokAddProviderIds,
];

const BYOK_ADD_PROVIDER_REGISTRY: Record<
  ByokAddProviderId,
  ByokAddProviderRegistryEntry
> = {
  ...(BUILTIN_PROVIDER_UI_ARTIFACTS.byokAddRegistry as unknown as Record<
    ByokAddProviderId,
    ByokAddProviderRegistryEntry
  >),
  ...(NON_AI_PROVIDER_UI_ARTIFACTS.byokAddRegistry as unknown as Record<
    ByokAddProviderId,
    ByokAddProviderRegistryEntry
  >),
};

const resolveNonAiByokManifest = (providerId: ByokAddProviderId) =>
  resolveNonAiProviderManifest(providerId as NonAiProviderId);

const isAiByokAddProviderId = (
  providerId: ByokAddProviderId
): providerId is ExtractByokAddAiProviderId =>
  AI_BYOK_ADD_PROVIDER_IDS.includes(providerId as ExtractByokAddAiProviderId);

const resolveByokAddProviderBindingPrefix = (
  providerId: ByokAddProviderId
): string =>
  resolveNonAiByokManifest(providerId)?.ui.byokAdd?.bindingPrefix ?? providerId;

const resolveByokAddLabelToken = (
  providerId: ByokAddProviderId,
  field: ByokAddProviderField
): ByokAddFieldLabelToken =>
  `${resolveByokAddProviderBindingPrefix(providerId)}_${
    (
      {
        apiKey: 'api_key',
        baseUrl: 'base_url',
        appId: 'app_id',
        secretId: 'secret_id',
        secretKey: 'secret_key',
      } as const
    )[field]
  }` as ByokAddFieldLabelToken;

const resolveByokAddValidateConfig = (
  providerId: ByokAddProviderId
): ByokAddProviderRegistryEntry['validate'] => {
  const nonAiManifest = resolveNonAiByokManifest(providerId);
  if (nonAiManifest) {
    return {
      type: 'stt',
      providerId: nonAiManifest.id as NonAiProviderId,
    };
  }
  if (!isAiByokAddProviderId(providerId)) {
    throw new Error(`unsupported_byok_add_provider:${providerId}`);
  }
  const manifest = resolveBuiltinAiProviderManifest(
    providerId as BuiltinAiProviderId
  );
  if (!manifest) {
    throw new Error(`missing_manifest_for_provider:${providerId}`);
  }
  const validateType = manifest.ui.byokAdd?.validateType ?? 'ai';
  if (validateType === 'ollama_with_models') {
    return {
      type: 'ollama_with_models',
      providerId: providerId as 'ollama',
    };
  }
  return {
    type: 'ai',
    providerId,
  };
};

export const listByokAddProviderIds = (): ByokAddProviderId[] =>
  BYOK_ADD_PROVIDER_ORDER.filter(providerId =>
    Boolean(BYOK_ADD_PROVIDER_REGISTRY[providerId])
  );

/** 中文：返回实际走通用 AI 凭据验证分支的 Provider，排除专用验证类型。 */
export const listByokAddGenericAiProviderIds = (): ByokAddProviderId[] =>
  listByokAddProviderIds().filter(
    providerId => getByokAddProviderValidateConfig(providerId).type === 'ai'
  );

export const resolveByokAddProviderDisplayName = (
  providerId: ByokAddProviderId
): string => {
  const nonAiManifest = resolveNonAiByokManifest(providerId);
  if (nonAiManifest?.ui.displayName) {
    return nonAiManifest.ui.displayName;
  }
  const aiManifest = resolveBuiltinAiProviderManifest(
    providerId as BuiltinAiProviderId
  );
  if (!aiManifest) {
    throw new Error(`missing_manifest_for_provider:${providerId}`);
  }
  return aiManifest.ui.displayName;
};

export const getByokAddProviderFields = (
  providerId: ByokAddProviderId
): readonly ByokAddProviderField[] =>
  BYOK_ADD_PROVIDER_REGISTRY[providerId].requiredFields;

export const getByokAddProviderValidateConfig = (
  providerId: ByokAddProviderId
) => BYOK_ADD_PROVIDER_REGISTRY[providerId].validate;

export const getByokAddProviderFieldBindings = (
  providerId: ByokAddProviderId
): readonly ByokAddProviderFieldBinding[] =>
  BYOK_ADD_PROVIDER_REGISTRY[providerId].fieldBindings;

export const resolveByokAddProviderFieldLabels = (
  providerId: ByokAddProviderId
): Record<string, string> | undefined => {
  const nonAiManifest = resolveNonAiByokManifest(providerId);
  if (nonAiManifest?.ui.byokAdd?.fieldLabels) {
    const result: Record<string, string> = {};
    for (const field of nonAiManifest.ui.byokAdd.fields) {
      const label = nonAiManifest.ui.byokAdd.fieldLabels[field];
      if (label) {
        result[resolveByokAddLabelToken(providerId, field)] = label;
      }
    }
    return result;
  }
  const manifest = resolveBuiltinAiProviderManifest(
    providerId as BuiltinAiProviderId
  );
  if (!manifest) {
    return undefined;
  }
  const fieldLabels = manifest.ui.byokAdd?.fieldLabels;
  if (!fieldLabels) {
    return undefined;
  }

  const result: Record<string, string> = {};
  if ('apiKey' in fieldLabels && fieldLabels.apiKey) {
    result[`${providerId}_api_key`] = fieldLabels.apiKey;
  }
  if ('baseUrl' in fieldLabels && fieldLabels.baseUrl) {
    result[`${providerId}_base_url`] = fieldLabels.baseUrl;
  }
  if ('appId' in fieldLabels && fieldLabels.appId) {
    result[`${providerId}_app_id`] = fieldLabels.appId;
  }
  if ('secretId' in fieldLabels && fieldLabels.secretId) {
    result[`${providerId}_secret_id`] = fieldLabels.secretId;
  }
  if ('secretKey' in fieldLabels && fieldLabels.secretKey) {
    result[`${providerId}_secret_key`] = fieldLabels.secretKey;
  }
  return result;
};

export const buildByokAddFieldLabelDictionary =
  (): ByokAddFieldLabelDictionary => {
    const result: Record<string, string> = {};
    for (const providerId of listByokAddProviderIds()) {
      const labels = resolveByokAddProviderFieldLabels(providerId);
      if (labels) {
        Object.assign(result, labels);
      }
    }
    return result as ByokAddFieldLabelDictionary;
  };

export const resolveProviderErrorMessages = (
  providerId: ExtractByokAddAiProviderId
): Record<string, string> | undefined => {
  const manifest = resolveBuiltinAiProviderManifest(
    providerId as BuiltinAiProviderId
  );
  return manifest?.ui.errorMessages as Record<string, string> | undefined;
};

export const buildProviderModelErrorMessages = (): Record<
  ExtractByokAddAiProviderId,
  Record<string, string>
> => {
  const result = {} as Record<
    ExtractByokAddAiProviderId,
    Record<string, string>
  >;
  for (const providerId of AI_BYOK_ADD_PROVIDER_IDS) {
    const messages = resolveProviderErrorMessages(providerId);
    if (messages) {
      result[providerId] = messages;
    }
  }
  return result;
};

export const resolveByokAddFieldLabel = (
  labelToken: ByokAddFieldLabelToken,
  labels: ByokAddFieldLabelDictionary
): string => labels[labelToken] ?? labelToken;

export const resolveByokAddFieldValue = (
  bindingKey: ByokAddFieldBindingKey,
  values: ByokAddFieldValueBag
): string => values[bindingKey] ?? '';
