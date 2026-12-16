import type { KnowledgeBaseConfig } from './knowledgeBase';
import type { KnowledgeImportJob } from 'shared/documents/knowledgeImportTypes';

/** 中文：将历史知识库及其文件清单转换为可独立选择的资料。 */
export const migrateKnowledgeSources = (
  /** 中文：当前保存的资料及历史知识库配置。 */ bases: KnowledgeBaseConfig[],
  /** 中文：SQLite 持久化的完整导入任务及状态。 */ jobs: KnowledgeImportJob[]
): KnowledgeBaseConfig[] => {
  const existing = new Map(bases.map(base => [base.id, base]));
  // 中文：重启时以 SQLite 删除标记补齐设置，禁止部分清理的资料重新进入搜索。
  const output = bases.map(base => {
    const scope = base.searchScope;
    const pending = jobs.some(job => job.deletionPending && (
      scope && 'documentVersion' in scope
        ? job.knowledgeBaseId === scope.knowledgeBaseId && job.documentVersion === scope.documentVersion
        : base.fileSource && job.knowledgeBaseId === base.id
    ));
    return pending ? { ...base, deletionPending: true, searchEnabled: false } : base;
  });
  for (const base of bases) {
    if (base.source !== 'file' || base.fileSource || (base.searchScope && 'documentVersion' in base.searchScope)) continue;
    const related = jobs.filter(job => job.knowledgeBaseId === base.id);
    const removed = new Set(base.removedDocumentVersions ?? []);
    const versions = [...new Set([...related.map(job => job.documentVersion).filter(Boolean), ...removed])];
    const position = output.findIndex(item => item.id === base.id);
    output[position] = { ...base, searchScope: { knowledgeBaseId: base.id, excludedDocumentVersions: versions } };
    const used = new Set<string>();
    for (const job of related) {
      if (job.status !== 'ready' || !job.documentVersion || used.has(job.documentVersion) || removed.has(job.documentVersion)) continue;
      used.add(job.documentVersion);
      const id = `source-${job.id}`;
      if (existing.has(id)) continue;
      const filename = job.document.source.name;
      output.push({
        id,
        name: filename.replace(/\.[^.]+$/, '') || filename,
        description: filename,
        source: 'file',
        fileSource: true,
        searchScope: { knowledgeBaseId: base.id, documentVersion: job.documentVersion },
        searchEnabled: !job.deletionPending && base.searchEnabled,
        ...(job.deletionPending ? { deletionPending: true } : {}),
        embeddingProviderId: job.embedding.route.providerId,
        embeddingModel: job.embedding.route.model,
        indexingStatus: 'ready',
        createdAt: job.createdAt,
        updatedAt: job.updatedAt,
      });
    }
  }
  return output;
};
