// 中文：知识文件导入组合根依赖契约；IO 与业务状态更新显式注入。
import type { KnowledgeBaseConfig } from 'lib/memory/knowledgeBase';
import type {
  KnowledgeImportEmbeddingSnapshot,
  KnowledgeImportStatus,
  KnowledgeImportStorage,
} from 'shared/documents/knowledgeImportTypes';
import type { KnowledgeDocumentWriter } from './KnowledgeDocumentImportService';
import type {
  DocumentImportDependencies,
  DocumentImportFileTask,
} from './documentImportTypes';
/** 中文：知识业务依赖原文件任务、存档和精确路由写入器，设置操作由组合根注入。 */
export interface KnowledgeDocumentCoordinatorDependencies {
  /** 中文：本机持久化正文和确认清单。 */ storage: KnowledgeImportStorage;
  /** 中文：按任务中的稳定分块身份删除向量，失败时保留资料记录。 */
  deleteVectors: (
    job: import('shared/documents/knowledgeImportTypes').KnowledgeImportJob
  ) => Promise<void>;
  /** 中文：删除历史库中不属于已知文件版本的剩余向量。 */
  deleteResidualVectors: (scope: { knowledgeBaseId: string; excludedDocumentVersions: string[] }) => Promise<void>;
  /** 中文：完成或恢复后同步历史文件资料及其搜索范围。 */
  syncSources?: (jobs: import('shared/documents/knowledgeImportTypes').KnowledgeImportJob[]) => void;
  /** 中文：读取资料映射到旧库和文件版本的范围。 */
  getSourceScope?: (id: string) => KnowledgeBaseConfig['searchScope'];
  /** 中文：持久记录删除的历史文件版本，防止迟到恢复重建。 */
  markSourceDeleted: (scope: { knowledgeBaseId: string; documentVersion: string }) => void;
  /** 中文：根据存档快照创建写入器，重试不能回读设置。 */ writerFactory(
    snapshot: KnowledgeImportEmbeddingSnapshot
  ): KnowledgeDocumentWriter;
  /** 中文：文件解析/OCR任务工厂。 */ createFileTask(
    onReady: DocumentImportDependencies['onReady']
  ): DocumentImportFileTask;
  /** 中文：只在准备版本时冻结当前Embedding配置，未配置则保留预览。 */ getEmbedding(): KnowledgeImportEmbeddingSnapshot | null;
  /** 中文：保存不可检索的新知识库元数据。 */ addBase(
    base: KnowledgeBaseConfig
  ): void;
  /** 中文：更新真实索引状态，不修改其他知识库。 */ updateBase(
    id: string,
    patch: Partial<KnowledgeBaseConfig>
  ): void;
  /** 中文：删除库元数据。 */ removeBase(id: string): void;
  /** 中文：恢复时按现有设置展示知识库名称。 */ getBaseName?: (
    id: string
  ) => string | undefined;
  /** 中文：恢复时识别尚未完成的新库；已有库索引状态不由文件任务改写。 */
  getBaseIndexingStatus?: (id: string) => KnowledgeImportStatus | undefined;
  /** 中文：追加前验证目标库使用当前完全相同的 Embedding 路由。 */
  canAppendToBase?: (id: string) => boolean;
  /** 中文：恢复时跳过已被删除的目标。 */ hasBase?: (id: string) => boolean;
  /** 中文：已有通知中心的有限原因入口。 */ notify(reason: string): void;
}
