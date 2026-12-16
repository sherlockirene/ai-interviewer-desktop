/**
 * Provider model IDs are used for requests and persistence; this catalog is
 * only for user-facing labels where an API ID differs from the official name.
 */
export const DEEPSEEK_FLASH_MODEL = {
  providerId: 'deepseek',
  apiId: 'deepseek-flash',
  displayName: 'DeepSeek-V4.1-Flash',
  revision: 'DeepSeek-V4.1-Flash-1017',
} as const;
export const DEEPSEEK_V4_PRO_MODEL = {
  providerId: 'deepseek',
  apiId: 'deepseek-v4-pro',
  displayName: 'DeepSeek-V4-Pro',
} as const;

const PROVIDER_MODEL_DISPLAY_NAMES: Readonly<
  Record<string, Readonly<Record<string, string>>>
> = {
  [DEEPSEEK_FLASH_MODEL.providerId]: {
    [DEEPSEEK_FLASH_MODEL.apiId]: DEEPSEEK_FLASH_MODEL.displayName,
    [DEEPSEEK_V4_PRO_MODEL.apiId]: DEEPSEEK_V4_PRO_MODEL.displayName,
  },
};

export const getProviderModelDisplayName = (
  providerId: string | undefined,
  modelId: string
): string =>
  PROVIDER_MODEL_DISPLAY_NAMES[providerId ?? '']?.[modelId] ?? modelId;
