// Provider-specific credential schema helpers shared by main/preload/renderer.
import {
  BUILTIN_AI_PROVIDER_MANIFEST_LIST,
  resolveBuiltinAiProviderManifest,
} from 'shared/providers';

export type ByokCredentialProviderSchema = {
  providerId: string;
  requiredFields: string[];
  optionalFields: string[];
  defaultRevealField: string;
  legacySingleValueField: string;
};

/**
 * Resolve BYOK credential schema from manifest.
 * Derives schema from manifest.ui.byokAdd fields.
 */
export const resolveByokCredentialSchemaFromManifest = (
  providerId: string
): ByokCredentialProviderSchema | undefined => {
  try {
    const manifest = resolveBuiltinAiProviderManifest(providerId);
    if (!manifest) return undefined;
    const byokAdd = manifest.ui.byokAdd;
    if (!byokAdd) return undefined;

    const fields = byokAdd.fields as string[];
    const requiredFields: string[] = [];
    const optionalFields: string[] = [];

    // Determine required vs optional based on field type
    for (const field of fields) {
      if (field === 'baseUrl' && providerId === 'ollama') {
        requiredFields.push(field);
      } else if (field === 'apiKey' && providerId === 'ollama') {
        optionalFields.push(field);
      } else {
        requiredFields.push(field);
      }
    }

    return {
      providerId,
      requiredFields,
      optionalFields,
      defaultRevealField: requiredFields[0] || optionalFields[0] || '',
      legacySingleValueField: requiredFields[0] || optionalFields[0] || '',
    };
  } catch {
    return undefined;
  }
};

/**
 * Build provider schemas from manifest for all builtin providers.
 */
export const buildProviderSchemasFromManifest = (): Record<
  string,
  ByokCredentialProviderSchema
> => {
  const schemas: Record<string, ByokCredentialProviderSchema> = {};

  // Build from AI manifests
  for (const manifest of BUILTIN_AI_PROVIDER_MANIFEST_LIST) {
    const schema = resolveByokCredentialSchemaFromManifest(manifest.id);
    if (schema) {
      schemas[manifest.id] = schema;
    }
  }

  // Add legacy STT provider (tencent-asr) - not in AI manifest
  schemas['tencent-asr'] = {
    providerId: 'tencent-asr',
    requiredFields: ['secretId', 'secretKey'],
    optionalFields: [],
    defaultRevealField: 'secretKey',
    legacySingleValueField: 'secretKey',
  };

  return schemas;
};

// Provider schemas derived from manifest.
const PROVIDER_SCHEMAS = buildProviderSchemasFromManifest();

const DEFAULT_SCHEMA: ByokCredentialProviderSchema = {
  providerId: 'default',
  requiredFields: ['value'],
  optionalFields: [],
  defaultRevealField: 'value',
  legacySingleValueField: 'value',
};

/** 中文：所有 Provider 共用的敏感字段判定；新增凭据 UI 不各自猜测密钥类型。 */
export const isSensitiveByokCredentialField = (
  /** 中文：Provider 凭据字段名，由凭据字段契约提供。 */
  field: string
): boolean =>
  field === 'apiKey' ||
  field === 'secretId' ||
  field === 'secretKey' ||
  field === 'token' ||
  field === 'password' ||
  field === 'authorization';

export const resolveByokCredentialSchema = (
  providerId: string
): ByokCredentialProviderSchema => {
  return (
    PROVIDER_SCHEMAS[providerId] ?? {
      ...DEFAULT_SCHEMA,
      providerId,
    }
  );
};

export const resolveLegacyValueField = (providerId: string): string =>
  resolveByokCredentialSchema(providerId).legacySingleValueField;

export const resolveDefaultRevealField = (
  providerId: string,
  payload: Record<string, string>
): string => {
  const schema = resolveByokCredentialSchema(providerId);
  if (payload[schema.defaultRevealField]) {
    return schema.defaultRevealField;
  }
  for (const field of schema.requiredFields) {
    if (payload[field]) {
      return field;
    }
  }
  for (const field of Object.keys(payload)) {
    if (payload[field]) {
      return field;
    }
  }
  return schema.defaultRevealField;
};
