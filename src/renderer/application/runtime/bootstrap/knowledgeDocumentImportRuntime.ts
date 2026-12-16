import { migrateKnowledgeSources } from 'lib/memory/knowledgeSourceMigration';
// 中文：知识文件导入生产组合根，唯一设置路由与本机存档在此连接，不复制业务流程。
import { createKnowledgeDocumentImportCoordinator } from 'renderer/application/domain/documents/KnowledgeDocumentImportCoordinator';
import type { KnowledgeDocumentCoordinatorDependencies } from 'renderer/application/domain/documents/knowledgeDocumentCoordinatorTypes';
import type { KnowledgeDocumentImportRuntime } from 'renderer/application/domain/documents/knowledgeImportViewTypes';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import type { KnowledgeImportStorage } from 'shared/documents/knowledgeImportTypes';
import { captureEmbeddingSettings } from '../factories/createEmbeddingProvider';
import { createKnowledgeDocumentWriter } from '../factories/createKnowledgeDocumentWriter';
import { resolveCollectionName } from '../factories/createVectorStore';
import { deleteKnowledgeDocumentVectors } from '../factories/deleteKnowledgeDocumentVectors';
import { deleteLegacyKnowledgeVectors } from '../factories/deleteLegacyKnowledgeVectors';
import { resolveEmbeddingExecutionRoute } from '../factories/embeddingCapabilityRoute';
import {
  createDocumentImportRuntime,
  notifyDocumentImport,
} from './documentImportRuntime';

let instance: KnowledgeDocumentImportRuntime | undefined;
/** 中文：存档只进行原生IO，延迟读取桥接以兼容应用装配和隔离的Story宿主。 */
const storage: KnowledgeImportStorage = {
  create: job => window.App.knowledgeImports.create(job),
  get: id => window.App.knowledgeImports.get(id),
  list: () => window.App.knowledgeImports.list(),
  save: (job, revision) => window.App.knowledgeImports.save(job, revision),
  updateProgress: input => window.App.knowledgeImports.updateProgress(input),
  remove: id => window.App.knowledgeImports.remove(id),
};
/** 中文：知识导入单例跨设置页面保留任务；应用重启只恢复存档，不自动重试。 */
export const getKnowledgeDocumentImportRuntime = (
  /** 中文：隔离宿主可显式注入向量边界；正式应用使用默认适配器。 */ adapters?: Partial<
    Pick<
      KnowledgeDocumentCoordinatorDependencies,
      'deleteVectors' | 'deleteResidualVectors' | 'writerFactory'
    >
  >
): KnowledgeDocumentImportRuntime => {
  if (!instance)
    instance = createKnowledgeDocumentImportCoordinator({
      storage,
      deleteVectors: adapters?.deleteVectors ?? deleteKnowledgeDocumentVectors,
      deleteResidualVectors:
        adapters?.deleteResidualVectors ?? deleteLegacyKnowledgeVectors,
      syncSources: jobs => {
        const settings = useSettingsStore.getState();
        const next = migrateKnowledgeSources(settings.knowledgeBases, jobs);
        if (JSON.stringify(next) !== JSON.stringify(settings.knowledgeBases))
          settings.setKnowledgeBases(next);
      },
      getSourceScope: id =>
        useSettingsStore.getState().knowledgeBases.find(base => base.id === id)
          ?.searchScope,
      markSourceDeleted: scope => {
        const settings = useSettingsStore.getState();
        const parent = settings.knowledgeBases.find(
          base => base.id === scope.knowledgeBaseId
        );
        if (!parent) throw new Error('knowledge_parent_missing');
        const versions = [
          ...new Set([
            ...(parent.removedDocumentVersions ?? []),
            scope.documentVersion,
          ]),
        ];
        settings.updateKnowledgeBase(parent.id, {
          removedDocumentVersions: versions,
        });
      },
      writerFactory: adapters?.writerFactory ?? createKnowledgeDocumentWriter,
      createFileTask: onReady => createDocumentImportRuntime({ onReady }),
      getEmbedding: () => {
        const result = resolveEmbeddingExecutionRoute(
          captureEmbeddingSettings(useSettingsStore.getState())
        );
        if (result.status === 'unavailable') return null;
        return {
          route: result.route,
          collectionName: resolveCollectionName(
            result.route.providerId,
            result.route.model
          ),
          maxChunkCharacters: 384,
        };
      },
      addBase: base => useSettingsStore.getState().addKnowledgeBase(base),
      updateBase: (id, patch) =>
        useSettingsStore.getState().updateKnowledgeBase(id, patch),
      removeBase: id => useSettingsStore.getState().removeKnowledgeBase(id),
      getBaseName: id =>
        useSettingsStore.getState().knowledgeBases.find(base => base.id === id)
          ?.name,
      getBaseIndexingStatus: id =>
        useSettingsStore.getState().knowledgeBases.find(base => base.id === id)
          ?.indexingStatus,
      canAppendToBase: id => {
        const settings = useSettingsStore.getState();
        const base = settings.knowledgeBases.find(item => item.id === id);
        const current = resolveEmbeddingExecutionRoute(
          captureEmbeddingSettings(settings)
        );
        return Boolean(
          base &&
            (base.indexingStatus === undefined ||
              base.indexingStatus === 'ready') &&
            current.status !== 'unavailable' &&
            base.embeddingProviderId === current.route.providerId &&
            base.embeddingModel === current.route.model
        );
      },
      hasBase: id =>
        useSettingsStore.getState().knowledgeBases.some(base => base.id === id),
      notify: notifyDocumentImport,
    });
  return instance;
};
/** 中文：Story/Test退出时取消当前IO并重置，避免任务穿透宿主边界。 */
export const resetKnowledgeDocumentImportRuntime = (): void => {
  instance?.cancelFile();
  if (instance)
    for (const job of instance.getState().jobs)
      if (job.status === 'indexing') void instance.cancelJob(job.id);
  instance = undefined;
};
