import { replaceModelCapabilitiesForSource } from 'shared/ai/modelCapabilities';
import type { AiProviderId } from 'shared/ai/types';
// Mutations for the canonical provider/service/credential binding registry.
import type {
  CapabilityBinding,
  CapabilitySelection,
  CapabilitySource,
} from 'shared/capabilities/capabilitySelection';
import type { MigratedCapabilityBindingReferences } from 'shared/capabilities/capabilitySelectionMigration';
import type { CapabilityCredentialIdentity } from 'shared/capabilities/modelCatalog';
import { removeCapabilityModelCatalogForCredential } from 'shared/capabilities/modelCatalog';
import type { SettingsState } from '../settingsStore.types';

type SettingsUpdater =
  | SettingsState
  | Partial<SettingsState>
  | ((state: SettingsState) => SettingsState | Partial<SettingsState>);

type SettingsSet = (updater: SettingsUpdater, replace?: false) => void;

/** 中文：能力 Binding 注册表的集中写入动作。 */
export type CapabilityBindingActions = {
  /** 中文：新增或更新一个已独立验证的 Provider Service 能力绑定。 */
  upsertCapabilityBinding: (binding: CapabilityBinding) => void;
  /** 中文：移除指定来源的绑定，并清掉引用已移除绑定的任务选择。 */
  removeCapabilityBindingsBySource: (source: CapabilitySource) => void;
  /** 中文：按精确 Binding ID 移除目录已撤销的单项能力及其选择。 */
  removeCapabilityBindingsById: (bindingIds: readonly string[]) => void;
  /** 中文：凭据已从安全存储删除后，原子清理其所有能力引用与发现快照。 */
  removeByokCredentialReferences: (
    /** 中文：已删除凭据所属的 Provider。 */
    providerId: AiProviderId,
    /** 中文：精确指定档案和凭据 ID，避免误删同 Provider 的其他密钥。 */
    credential: CapabilityCredentialIdentity
  ) => void;
  /** 中文：启动时原子应用旧凭据引用迁移，并同步域选择及任务选择。 */
  applyCapabilityBindingMigration: (
    /** 中文：迁移器完成凭据身份归一和所有正式引用重映射后的结果。 */
    migration: MigratedCapabilityBindingReferences
  ) => void;
};

/** 中文：从绑定表和所有正式选择中精确移除一组 Binding。 */
const removeCapabilityBindings = (
  /** 中文：设置 Store 的当前不可变状态快照。 */
  state: SettingsState,
  /** 中文：调用方已经确认要删除的 Binding ID 集合。 */
  bindingIds: ReadonlySet<string>
): SettingsState | Partial<SettingsState> => {
  const removedBindingIds = new Set(
    Object.keys(state.capabilityBindingsById).filter(bindingId =>
      bindingIds.has(bindingId)
    )
  );
  if (removedBindingIds.size === 0) {
    return state;
  }

  const capabilityBindingsById = Object.fromEntries(
    Object.entries(state.capabilityBindingsById).filter(
      ([bindingId]) => !removedBindingIds.has(bindingId)
    )
  );
  const capabilitySelectionByDomain = {
    ...state.capabilitySelectionByDomain,
  };
  const clearedDomains = new Set<CapabilitySelection['domain']>();
  for (const [domain, selection] of Object.entries(
    capabilitySelectionByDomain
  )) {
    if (selection && removedBindingIds.has(selection.bindingId)) {
      clearedDomains.add(domain as CapabilitySelection['domain']);
      delete capabilitySelectionByDomain[
        domain as CapabilitySelection['domain']
      ];
    }
  }
  const capabilitySelectionByTask = { ...state.capabilitySelectionByTask };
  for (const [taskType, selection] of Object.entries(
    capabilitySelectionByTask
  )) {
    if (removedBindingIds.has(selection.bindingId)) {
      delete capabilitySelectionByTask[
        taskType as keyof typeof capabilitySelectionByTask
      ];
    }
  }
  const providerSourceByDomain = { ...state.providerSourceByDomain };
  const selectedServiceByDomain = { ...state.selectedServiceByDomain };
  for (const domain of clearedDomains) {
    providerSourceByDomain[domain] = {};
    selectedServiceByDomain[domain] = {};
  }
  return {
    capabilityBindingsById,
    capabilitySelectionByDomain,
    capabilitySelectionByTask,
    providerSourceByDomain,
    selectedServiceByDomain,
  };
};

/**
 * 创建能力 Binding 注册表写入动作。
 *
 * @param set 中文：设置单例提供的原子状态更新函数。
 */
export const createCapabilityBindingActions = (
  set: SettingsSet
): CapabilityBindingActions => ({
  upsertCapabilityBinding: binding =>
    set(state => ({
      capabilityBindingsById: {
        ...state.capabilityBindingsById,
        [binding.bindingId]: binding,
      },
    })),
  removeCapabilityBindingsBySource: source =>
    set(state =>
      removeCapabilityBindings(
        state,
        new Set(
          Object.values(state.capabilityBindingsById)
            .filter(binding => binding.source === source)
            .map(binding => binding.bindingId)
        )
      )
    ),
  removeCapabilityBindingsById: bindingIds =>
    set(state => removeCapabilityBindings(state, new Set(bindingIds))),
  removeByokCredentialReferences: (providerId, credential) =>
    set(state => {
      const secretsProfileId = credential.secretsProfileId.trim();
      const credentialId = credential.credentialId.trim();
      if (!secretsProfileId || !credentialId) {
        return state;
      }
      const matchingBindingIds = Object.values(state.capabilityBindingsById)
        .filter(
          binding =>
            binding.source === 'byok' &&
            binding.providerId === providerId &&
            binding.secretsProfileId?.trim() === secretsProfileId &&
            binding.credentialId?.trim() === credentialId
        )
        .map(binding => binding.bindingId);
      const bindingPatch = removeCapabilityBindings(
        state,
        new Set(matchingBindingIds)
      );
      return {
        ...bindingPatch,
        capabilityModelCatalogs: (['ai', 'embedding', 'tts'] as const).reduce(
          (catalogs, domain) =>
            removeCapabilityModelCatalogForCredential({
              catalogs,
              domain,
              providerId,
              credential: { secretsProfileId, credentialId },
            }),
          state.capabilityModelCatalogs
        ),
        aiModelCapabilitiesBySource: replaceModelCapabilitiesForSource({
          current: state.aiModelCapabilitiesBySource,
          providerId,
          source: 'byok',
          credential: { secretsProfileId, credentialId },
          capabilities: null,
        }),
      };
    }),
  applyCapabilityBindingMigration: migration =>
    set(state => {
      const clearedDomains = Object.keys(
        state.capabilitySelectionByDomain
      ).filter(
        domain =>
          !migration.selectionByDomain[domain as CapabilitySelection['domain']]
      ) as CapabilitySelection['domain'][];
      const providerSourceByDomain = { ...state.providerSourceByDomain };
      const selectedServiceByDomain = { ...state.selectedServiceByDomain };
      for (const domain of clearedDomains) {
        providerSourceByDomain[domain] = {};
        selectedServiceByDomain[domain] = {};
      }
      return {
        capabilityBindingsById: migration.bindingsById,
        capabilitySelectionByDomain: migration.selectionByDomain,
        capabilitySelectionByTask: migration.selectionByTask,
        providerSourceByDomain,
        selectedServiceByDomain,
      };
    }),
});
