// knowledgeBase defines long-term memory knowledge base configuration.
import type { KnowledgeImportStatus } from 'shared/documents/knowledgeImportTypes';
import {
  type KnowledgeSourceScope,
  encodeKnowledgeSourceScope,
} from './knowledgeSourceScope';

export type KnowledgeBaseSource = 'interview' | 'file';

/**
 * Knowledge base metadata for long-term memory.
 *
 * Semantics:
 * - `id` is immutable and treated like a UUID.
 * - 删除资料时由导入协调器清理对应向量与记录，不影响其他资料。
 * - Stored memory entries must never migrate across knowledge bases.
 */
export type KnowledgeBaseConfig = {
  id: string;
  name: string;
  description?: string;
  source: KnowledgeBaseSource;
  searchEnabled: boolean;
  embeddingProviderId?: string;
  embeddingModel?: string;
  /** 中文：旧库迁移后的文件来源，限定原库和文档版本。 */
  searchScope?: KnowledgeSourceScope;
  /** 中文：新导入资料的身份已独立，无需再做旧库拆分。 */
  fileSource?: boolean;
  /** 中文：文件删除未完成，禁止将残缺资料用于检索。 */
  deletionPending?: boolean;
  /** 中文：仅供保留历史关联的容器，不向用户展示或加入检索。 */
  hidden?: boolean;
  /** 中文：已删除的历史文件版本，阻止迟到存档重建或混入旧资料。 */
  removedDocumentVersions?: string[];
  /** 中文：仅新导入保存真实索引状态；缺失表示旧版可用库。 */
  indexingStatus?: KnowledgeImportStatus;
  createdAt: number;
  updatedAt: number;
};

/** 中文：两个检索配置入口共用的可用性与模型兼容边界。 */
export const selectSearchableKnowledgeBaseIds = (
  /** 中文：用户配置的知识库列表，不在选择器里修改状态。 */
  bases: KnowledgeBaseConfig[],
  /** 中文：当前 Embedding 身份；旧库缺少身份时保持既有使用行为。 */
  embedding?: { providerId: string | null; model?: string }
): string[] =>
  bases
    .filter(base => {
      if (base.hidden || base.deletionPending) return false;
      // 中文：旧文件库尚未完成范围迁移时，不允许降级为整库搜索。
      if (base.source === 'file' && !base.fileSource && !base.searchScope)
        return false;
      if (
        !base.searchEnabled ||
        (base.indexingStatus !== undefined && base.indexingStatus !== 'ready')
      )
        return false;
      if (!embedding || !base.embeddingProviderId) return true;
      if (base.embeddingProviderId !== embedding.providerId) return false;
      return !base.embeddingModel || base.embeddingModel === embedding.model;
    })
    .map(base =>
      base.searchScope ? encodeKnowledgeSourceScope(base.searchScope) : base.id
    );

export const INTERVIEW_KNOWLEDGE_BASE_ID = 'interview';

export const createInterviewKnowledgeBase = (
  now: () => number = () => Date.now()
): KnowledgeBaseConfig => {
  const timestamp = now();
  return {
    id: INTERVIEW_KNOWLEDGE_BASE_ID,
    name: 'Interview Knowledge Base',
    description: 'Interview session summaries and key points.',
    source: 'interview',
    searchEnabled: true,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
};
