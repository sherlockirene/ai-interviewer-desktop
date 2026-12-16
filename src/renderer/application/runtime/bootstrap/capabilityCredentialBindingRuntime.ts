import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import type { CapabilityBinding } from 'shared/capabilities/capabilitySelection';
import {
  type LegacyCapabilityBindingReference,
  type MigratedCapabilityBindingReferences,
  extractLegacySttCredentialId,
  migrateLegacyCapabilityBindingReferences,
} from 'shared/capabilities/capabilitySelectionMigration';
import type { ByokProfileProviderSnapshot } from 'shared/secrets/types';
import { initializeSttCredentialRuntime } from './sttCredentialRuntime';

/** 中文：旧快照 Binding 与其精确凭据目录查询键。 */
type LegacyCredentialLookup = {
  /** 中文：旧快照中的 Binding 主键，迁移后用于重映射所有 Selection。 */
  bindingId: string;
  /** 中文：凭据安全存储档案；只在一次性旧数据迁移时解析。 */
  secretsProfileId: string;
  /** 中文：凭据所属 Provider，防止同档案下跨 Provider 误匹配。 */
  providerId: string;
};

/** 中文：运行时迁移的输入，避免分别修改域路由和 AI 任务路由。 */
export type LegacyByokCredentialReferenceMigrationInput = {
  /** 中文：旧 STT 合成引用缺少档案时使用的迁移期档案快照。 */
  byokActiveProfileId: string;
  /** 中文：旧设置中按能力域保存的正式选择。 */
  selectionByDomain: Parameters<
    typeof migrateLegacyCapabilityBindingReferences
  >[0]['selectionByDomain'];
  /** 中文：旧设置中按 AI 任务保存的正式选择。 */
  selectionByTask: Parameters<
    typeof migrateLegacyCapabilityBindingReferences
  >[0]['selectionByTask'];
  /** 中文：旧版/新版混存的 Binding；只在此迁移边界读取旧字段。 */
  bindingsById: Record<string, CapabilityBinding>;
  /** 中文：按明确档案 ID 读取非敏感凭据摘要，不返回密钥明文。 */
  listProfileProviderSnapshots: (
    secretsProfileId: string
  ) => Promise<ByokProfileProviderSnapshot[]>;
  /** 中文：一次性原子应用迁移后的 Binding 与所有 Selection。 */
  applyMigration: (migration: MigratedCapabilityBindingReferences) => void;
};

/** 中文：从旧绑定读取迁移字段；此类型不会进入新 Binding 或请求 Route。 */
type LegacyStoredBinding = CapabilityBinding & {
  /** 中文：旧版误用作安全档案或 STT 合成引用的字段。 */
  credentialProfileId?: string;
};

/** 中文：读取旧快照的凭据档案 ID；新请求路径不会调用此函数。 */
const resolveLegacySecretsProfileId = (input: {
  /** 中文：当前旧 Binding。 */
  binding: LegacyStoredBinding;
  /** 中文：设置快照中的旧活动档案，只用于无法还原历史档案的旧数据。 */
  byokActiveProfileId: string;
}): string => {
  const frozenProfileId = input.binding.secretsProfileId?.trim();
  if (frozenProfileId) {
    return frozenProfileId;
  }
  if (input.binding.domain === 'stt') {
    return input.byokActiveProfileId.trim() || 'default';
  }
  return (
    input.binding.credentialProfileId?.trim() ||
    input.byokActiveProfileId.trim() ||
    'default'
  );
};

/** 中文：只在旧快照无法冻结凭据 ID 时，读取一次对应档案的最近使用凭据。 */
export const migrateLegacyByokCredentialReferences = async (
  /** 中文：旧设置快照、安全存储摘要读取接口和原子迁移提交动作。 */
  input: LegacyByokCredentialReferenceMigrationInput
): Promise<void> => {
  const legacyBindingsById: Record<string, LegacyCapabilityBindingReference> =
    {};
  const lookupsByProfileAndProvider = new Map<
    string,
    LegacyCredentialLookup[]
  >();

  for (const [bindingId, binding] of Object.entries(input.bindingsById)) {
    const legacyBinding = binding as LegacyStoredBinding;
    legacyBindingsById[bindingId] = {
      ...legacyBinding,
      bindingId,
      credentialProfileId: legacyBinding.credentialProfileId,
    };
    if (legacyBinding.source !== 'byok' || legacyBinding.credentialId?.trim()) {
      continue;
    }
    if (
      legacyBinding.domain === 'stt' &&
      extractLegacySttCredentialId(
        legacyBinding.providerId,
        legacyBinding.credentialProfileId
      )
    ) {
      continue;
    }

    const secretsProfileId = resolveLegacySecretsProfileId({
      binding: legacyBinding,
      byokActiveProfileId: input.byokActiveProfileId,
    });
    const lookupKey = JSON.stringify([
      secretsProfileId,
      legacyBinding.providerId,
    ]);
    const lookups = lookupsByProfileAndProvider.get(lookupKey) ?? [];
    lookups.push({
      bindingId,
      secretsProfileId,
      providerId: legacyBinding.providerId,
    });
    lookupsByProfileAndProvider.set(lookupKey, lookups);
  }

  const resolvedCredentialIdsByBindingId: Record<string, string> = {};
  for (const lookups of lookupsByProfileAndProvider.values()) {
    const firstLookup = lookups[0];
    if (!firstLookup) {
      continue;
    }
    try {
      const snapshots = await input.listProfileProviderSnapshots(
        firstLookup.secretsProfileId
      );
      const providerSnapshot = snapshots.find(
        snapshot => snapshot.providerId === firstLookup.providerId
      );
      const credentialId = providerSnapshot?.lastUsedCredentialId?.trim();
      if (
        !credentialId ||
        !providerSnapshot?.credentialSummaries.some(
          summary => summary.credentialId === credentialId
        )
      ) {
        continue;
      }
      for (const lookup of lookups) {
        resolvedCredentialIdsByBindingId[lookup.bindingId] = credentialId;
      }
    } catch {
      // 中文：安全摘要读取失败不阻断启动；不完整的旧 BYOK 路由会失败关闭。
    }
  }

  const migration = migrateLegacyCapabilityBindingReferences({
    bindingsById: legacyBindingsById,
    selectionByDomain: input.selectionByDomain,
    selectionByTask: input.selectionByTask,
    byokActiveProfileId: input.byokActiveProfileId,
    resolvedCredentialIdsByBindingId,
  });
  if (
    JSON.stringify(migration.bindingsById) ===
      JSON.stringify(input.bindingsById) &&
    JSON.stringify(migration.selectionByDomain) ===
      JSON.stringify(input.selectionByDomain) &&
    JSON.stringify(migration.selectionByTask) ===
      JSON.stringify(input.selectionByTask)
  ) {
    return;
  }
  input.applyMigration(migration);
};

let capabilityCredentialBootstrapPromise: Promise<void> | null = null;
/** 中文：运行时生命周期身份，丢弃已经失效的异步初始化结果。 */
let bootstrapGeneration = 0;

/** 中文：失效当前凭据启动缓存；下一次应用挂载重新读取其设置和接口。 */
export const resetCapabilityCredentialRuntime = (): void => {
  bootstrapGeneration += 1;
  capabilityCredentialBootstrapPromise = null;
};

/** 中文：等待持久化设置完成恢复，避免迁移初始默认态并覆盖真实路由。 */
const waitForSettingsHydration = async (): Promise<void> => {
  const persist = useSettingsStore.persist;
  if (persist.hasHydrated()) {
    return;
  }
  await new Promise<void>(resolve => {
    let unsubscribe = () => {};
    const finish = () => {
      unsubscribe();
      resolve();
    };
    unsubscribe = persist.onFinishHydration(finish);
    if (persist.hasHydrated()) {
      finish();
    }
  });
};

/** 中文：应用启动先统一迁移凭据身份，再恢复已冻结 STT 凭据供路由执行。 */
export const initializeCapabilityCredentialRuntime = (): Promise<void> => {
  if (capabilityCredentialBootstrapPromise) {
    return capabilityCredentialBootstrapPromise;
  }
  capabilityCredentialBootstrapPromise = (async () => {
    const generation = bootstrapGeneration;
    await waitForSettingsHydration();
    if (generation !== bootstrapGeneration) return;
    const byokSecrets =
      typeof window === 'undefined' ? undefined : window.App?.byokSecrets;
    const listProfileProviderSnapshots =
      byokSecrets?.listProfileProviderSnapshots;
    if (byokSecrets && listProfileProviderSnapshots) {
      const settings = useSettingsStore.getState();
      await migrateLegacyByokCredentialReferences({
        byokActiveProfileId: settings.byokActiveProfileId,
        selectionByDomain: settings.capabilitySelectionByDomain,
        selectionByTask: settings.capabilitySelectionByTask,
        bindingsById: settings.capabilityBindingsById,
        listProfileProviderSnapshots: secretsProfileId =>
          listProfileProviderSnapshots.call(byokSecrets, secretsProfileId),
        applyMigration: migration => {
          if (generation !== bootstrapGeneration) return;
          useSettingsStore
            .getState()
            .applyCapabilityBindingMigration(migration);
        },
      });
    }
    if (generation === bootstrapGeneration)
      await initializeSttCredentialRuntime();
  })();
  return capabilityCredentialBootstrapPromise;
};
