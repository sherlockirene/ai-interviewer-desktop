import type { KnowledgeImportJob } from 'shared/documents/knowledgeImportTypes';
import type { KnowledgeBaseListItem } from './knowledgeBaseSectionTypes';

/** 中文：建立任务索引，资料行只关联属于自身且已完成的真实文件。 */
export const createKnowledgeSourceJobsResolver = (
  /** 中文：本机存档中读取的全部导入任务。 */ jobs: KnowledgeImportJob[]
): ((base: KnowledgeBaseListItem) => KnowledgeImportJob[]) => {
  const byBase = new Map<string, KnowledgeImportJob[]>();
  for (const job of jobs) {
    if (job.status !== 'ready' || job.deletionPending) continue;
    const list = byBase.get(job.knowledgeBaseId) ?? [];
    list.push(job);
    byBase.set(job.knowledgeBaseId, list);
  }
  return (base: KnowledgeBaseListItem) => {
    const scope = base.searchScope;
    if (!scope) return byBase.get(base.id) ?? [];
    if ('excludedDocumentVersions' in scope) return [];
    return (byBase.get(scope.knowledgeBaseId) ?? []).filter(
      job => job.documentVersion === scope.documentVersion
    );
  };
};
