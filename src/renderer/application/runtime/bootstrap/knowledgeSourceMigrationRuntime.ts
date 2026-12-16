import type { KnowledgeBaseConfig } from 'lib/memory/knowledgeBase';
import type { KnowledgeImportJob } from 'shared/documents/knowledgeImportTypes';
import { migrateKnowledgeSources } from 'lib/memory/knowledgeSourceMigration';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { notifyDocumentImport } from './documentImportRuntime';

/** 中文：等待存档后迁移历史文件范围。 */
export const migrateStoredKnowledgeSources = async (input: {
  /** 中文：读取已持久化的导入任务。 */ list: () => Promise<KnowledgeImportJob[]>;
  /** 中文：获取最新设置快照。 */ getBases: () => KnowledgeBaseConfig[];
  /** 中文：原子保存迁移后的资料。 */ setBases: (bases: KnowledgeBaseConfig[]) => void;
}): Promise<void> => {
  const jobs = await input.list();
  const bases = input.getBases();
  const migrated = migrateKnowledgeSources(bases, jobs);
  if (JSON.stringify(migrated) !== JSON.stringify(bases)) input.setBases(migrated);
};

/** 中文：设置完成恢复后迁移旧资料；失败时旧范围保持关闭并通知用户。 */
export const startKnowledgeSourceMigration = (): (() => void) => {
  let active = true;
  const run = () => {
    if (!active || typeof window === 'undefined' || !window.App?.knowledgeImports) return;
    void migrateStoredKnowledgeSources({
      list: () => window.App.knowledgeImports.list(),
      getBases: () => useSettingsStore.getState().knowledgeBases,
      setBases: bases => { if (active) useSettingsStore.getState().setKnowledgeBases(bases); },
    }).catch(() => { if (active) notifyDocumentImport('document_source_migration_failed'); });
  };
  if (useSettingsStore.persist.hasHydrated()) run();
  const unsubscribe = useSettingsStore.persist.onFinishHydration(run);
  return () => { active = false; unsubscribe(); };
};
