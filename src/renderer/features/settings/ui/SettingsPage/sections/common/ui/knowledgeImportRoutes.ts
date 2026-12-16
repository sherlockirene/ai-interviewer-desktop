import type { KnowledgeImportQueueItem } from 'renderer/application/domain/documents/knowledgeImportViewTypes';
import type { KnowledgeImportEmbeddingSnapshot } from 'shared/documents/knowledgeImportTypes';

/** 中文：批量确认区展示的一组实际冻结模型，关联文件用于区分多模型批次。 */
export interface ReadyKnowledgeImportRoute {
  /** 中文：模型提供方的稳定身份。 */ providerId: string;
  /** 中文：冻结的模型名称。 */ model: string;
  /** 中文：本地、自有凭据或平台服务来源。 */ source: KnowledgeImportEmbeddingSnapshot['route']['source'];
  /** 中文：使用此模型的待确认文件身份。 */ itemIds: string[];
}

/** 中文：只汇总可以确认入库的文件，不将不同来源或模型错误合并。 */
export const getReadyKnowledgeImportRoutes = (
  /** 中文：当前待处理文件的真实快照。 */ items: KnowledgeImportQueueItem[]
): ReadyKnowledgeImportRoute[] => {
  const routes = new Map<string, ReadyKnowledgeImportRoute>();
  for (const item of items) {
    const job = item.job;
    if (
      !item.preview ||
      item.preparingPreview ||
      item.fileImport.phase !== 'preview' ||
      !job ||
      job.status !== 'awaiting_confirmation' ||
      job.deletionPending
    )
      continue;
    const { providerId, model, source } = job.embedding.route;
    const key = JSON.stringify([providerId, model, source]);
    const group = routes.get(key) ?? { providerId, model, source, itemIds: [] };
    group.itemIds.push(item.id);
    routes.set(key, group);
  }
  return [...routes.values()];
};
