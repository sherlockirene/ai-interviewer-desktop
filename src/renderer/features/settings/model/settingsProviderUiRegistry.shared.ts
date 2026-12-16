// Shared types and pure builders for settings provider UI registry.
import type { AiProviderId } from 'shared/ai/types';
import { BUILTIN_AI_PROVIDER_IDS } from 'shared/providers';

export type ByokAddFieldLabelToken = string;

export type ByokAddFieldBindingKey =
  `${string}.${'apiKey' | 'baseUrl' | 'appId' | 'secretId' | 'secretKey'}`;

export type ByokAddProviderFieldBinding = {
  field: 'apiKey' | 'baseUrl' | 'appId' | 'secretId' | 'secretKey';
  labelToken: ByokAddFieldLabelToken;
  bindingKey: ByokAddFieldBindingKey;
};

export type ProviderUiManifestLike<TProviderId extends string> = {
  id: TProviderId;
  ui: {
    displayName: string;
    byokAdd?: {
      fields: readonly (
        | 'apiKey'
        | 'baseUrl'
        | 'appId'
        | 'secretId'
        | 'secretKey'
      )[];
      validateType: 'ai' | 'ollama_with_models' | 'stt';
      bindingPrefix?: string;
      fieldLabels: Partial<
        Record<
          'apiKey' | 'baseUrl' | 'appId' | 'secretId' | 'secretKey',
          string
        >
      >;
    };
  };
};

export const createProviderUiArtifactsFromManifests = <
  TProviderId extends string,
>(
  manifests: readonly ProviderUiManifestLike<TProviderId>[]
): {
  byokAddProviderIds: TProviderId[];
  byokAddRegistry: Record<
    TProviderId,
    {
      id: TProviderId;
      requiredFields: readonly (
        | 'apiKey'
        | 'baseUrl'
        | 'appId'
        | 'secretId'
        | 'secretKey'
      )[];
      fieldBindings: readonly ByokAddProviderFieldBinding[];
      validate: {
        type: 'ai' | 'ollama_with_models' | 'stt';
        providerId: TProviderId;
      };
    }
  >;
} => {
  const byokAddProviderIds = manifests
    .filter(manifest => Boolean(manifest.ui.byokAdd))
    .map(manifest => manifest.id);
  const byokAddRegistry = Object.fromEntries(
    manifests
      .filter(
        (
          manifest
        ): manifest is ProviderUiManifestLike<TProviderId> & {
          ui: ProviderUiManifestLike<TProviderId>['ui'] & {
            byokAdd: NonNullable<
              ProviderUiManifestLike<TProviderId>['ui']['byokAdd']
            >;
          };
        } => Boolean(manifest.ui.byokAdd)
      )
      .map(manifest => {
        const bindingPrefix = manifest.ui.byokAdd.bindingPrefix ?? manifest.id;
        const fieldBindings = manifest.ui.byokAdd.fields.map(field => ({
          field,
          labelToken: `${bindingPrefix}_${
            (
              {
                apiKey: 'api_key',
                baseUrl: 'base_url',
                appId: 'app_id',
                secretId: 'secret_id',
                secretKey: 'secret_key',
              } as const
            )[field]
          }` as ByokAddFieldLabelToken,
          bindingKey: `${bindingPrefix}.${field}` as ByokAddFieldBindingKey,
        }));
        return [
          manifest.id,
          {
            id: manifest.id,
            requiredFields: manifest.ui.byokAdd.fields,
            fieldBindings,
            validate: {
              type: manifest.ui.byokAdd.validateType,
              providerId: manifest.id,
            },
          },
        ];
      })
  ) as unknown as {
    [K in TProviderId]: {
      id: K;
      requiredFields: readonly (
        | 'apiKey'
        | 'baseUrl'
        | 'appId'
        | 'secretId'
        | 'secretKey'
      )[];
      fieldBindings: readonly ByokAddProviderFieldBinding[];
      validate: { type: 'ai' | 'ollama_with_models' | 'stt'; providerId: K };
    };
  };
  return {
    byokAddProviderIds,
    byokAddRegistry,
  };
};

export type ByokAddFieldLabelDictionary = Record<
  ByokAddFieldLabelToken,
  string
>;

export type ByokAddFieldValueBag = Partial<
  Record<ByokAddFieldBindingKey, string>
>;

export type ByokAddFieldLabelInput = {
  [K in ByokAddFieldLabelToken]: string;
};

export const createByokAddFieldLabelDictionary = (
  labels: ByokAddFieldLabelInput
): ByokAddFieldLabelDictionary => labels as ByokAddFieldLabelDictionary;

export const createByokAddFieldValueBag = (
  values: Partial<Record<ByokAddFieldBindingKey, string>>
): ByokAddFieldValueBag => ({ ...values });

/**
 * 中文注释：按 provider manifest 生成固定键集合，避免 UI 层手写 provider 字面量。
 */
export const createAiProviderRecord = <T>(
  valueFactory: (providerId: AiProviderId) => T
): Record<AiProviderId, T> => {
  const record = {} as Record<AiProviderId, T>;
  for (const providerId of BUILTIN_AI_PROVIDER_IDS) {
    record[providerId] = valueFactory(providerId);
  }
  return record;
};
