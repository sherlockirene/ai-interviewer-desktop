// 持久化浅合并的能力域边界：保留已保存域，并补齐新增域默认值。
import type { SettingsSnapshot } from './settingsStoreDefaults';

const DOMAIN_MAP_KEYS = [
  'capabilitySelectionByDomain',
  'providerSourceByDomain',
  'providerHealthByDomain',
  'availableProvidersByDomain',
  'serverManagedProvidersByDomain',
  'lastValidatedAtByDomain',
  'selectedModelByDomain',
  'selectedServiceByDomain',
] as const satisfies readonly (keyof SettingsSnapshot)[];

type CapabilityDomainDefaults = Pick<
  SettingsSnapshot,
  (typeof DOMAIN_MAP_KEYS)[number]
>;

/** 同版本也可能缺新增能力域；仅补域，不改写已保存模型、来源或身份。 */
export const restoreSettingsCapabilityDomains = (
  current: CapabilityDomainDefaults,
  persisted: Partial<CapabilityDomainDefaults> | undefined
): CapabilityDomainDefaults =>
  Object.fromEntries(
    DOMAIN_MAP_KEYS.map(key => [key, { ...current[key], ...persisted?.[key] }])
  ) as CapabilityDomainDefaults;
