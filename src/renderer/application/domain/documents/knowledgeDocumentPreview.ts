import type {
  KnowledgeImportEmbeddingSnapshot,
  KnowledgeImportJob,
  KnowledgeImportMetrics,
  KnowledgeImportStorage,
} from 'shared/documents/knowledgeImportTypes';
// 中文：知识预览的正文投影和未入库版本替换；不执行 Embedding。
import type { DocumentExtraction } from 'shared/documents/types';
import type { KnowledgeDocumentImportService } from './KnowledgeDocumentImportService';
import type { KnowledgeDocumentPreview } from './knowledgeImportViewTypes';

/** 中文：当前文件绑定的目标和待确认版本。 */
export interface KnowledgeImportTarget {
  /** 中文：当前待确认清单身份。 */ id: string;
  /** 中文：同一次导入始终保持的知识库身份。 */ baseId: string;
  /** 中文：用户输入的知识库名称。 */ name: string;
  /** 中文：目标库由本次文件创建；移除待入库文件时才可删除该库。 */ isNewBase: boolean;
  /** 中文：已持久化的冻结清单。 */ job?: KnowledgeImportJob;
  /** 中文：缺少 Embedding 配置时保留解析正文。 */ document?: DocumentExtraction;
}

/** 中文：共用预览投影，恢复和新文件使用相同字段。 */
export const buildKnowledgeDocumentPreview = (
  /** 中文：用户输入的名称。 */ name: string,
  /** 中文：规范化文档正文。 */ document: DocumentExtraction,
  /** 中文：确认入库使用的冻结配置，缺配置时为空。 */ embedding?: KnowledgeImportEmbeddingSnapshot | null
): KnowledgeDocumentPreview => ({
  name,
  documentId: document.id,
  text: document.text,
  pages: document.pages.map(page => ({
    pageNumber: page.pageNumber,
    text: page.text,
    contentFormat: page.contentFormat ?? (document.source.format === 'md' ? 'markdown' : 'plain'),
  })),
  characters: document.text.length,
  source: embedding?.route.source ?? '',
  model: embedding?.route.model ?? '',
  layoutWarningPages: document.warnings.flatMap(warning =>
    warning.reason === 'document_layout_approximate' &&
    warning.pageNumber !== undefined
      ? [warning.pageNumber]
      : []
  ),
});

/** 中文：先保存新预览，再删除从未写入的旧清单；失败不丢旧正文。 */
export const prepareKnowledgeDocumentVersion = async (
  /** 中文：版本替换所需边界，不接触页面或 Provider。 */ input: {
    /** 中文：当前导入目标。 */ active: KnowledgeImportTarget;
    /** 中文：本轮识别后的完整或显式接受的部分正文。 */ document: DocumentExtraction;
    /** 中文：本轮确认时冻结的向量配置。 */ embedding: KnowledgeImportEmbeddingSnapshot;
    /** 中文：共享文件任务记录的解析与 OCR 实际耗时。 */ metrics?: Pick<
      KnowledgeImportMetrics,
      'parseDurationMs' | 'ocrDurationMs'
    >;
    /** 中文：原有清单准备服务。 */ service: KnowledgeDocumentImportService;
    /** 中文：存档 IO。 */ storage: KnowledgeImportStorage;
    /** 中文：删除期间的迟到清理门禁。 */ isCurrent(): boolean;
    /** 中文：协调器提前注册的清单身份，便于原子投影版本替换。 */ jobId?: string;
  }
): Promise<{ job: KnowledgeImportJob; replacedId?: string } | null> => {
  const { active, document, embedding, metrics, service, storage, isCurrent } =
    input;
  const previous = active.job;
  // 中文：只有尚未入库且没有确认块的版本允许替换，已可用库不在此入口修改。
  if (
    previous &&
    (previous.status !== 'awaiting_confirmation' ||
      previous.chunks.some(chunk => chunk.status === 'acknowledged'))
  )
    return null;
  const replacedId = previous ? previous.id : undefined;
  const job = await service.prepare({
    id: input.jobId ?? (replacedId ? crypto.randomUUID() : active.id),
    knowledgeBaseId: active.baseId,
    targetRevision: 0,
    document,
    embedding,
    metrics,
    acceptedPartial: document.completeness === 'partial',
  });
  if (!isCurrent()) {
    await storage.remove(job.id);
    return null;
  }
  if (replacedId) {
    try {
      await storage.remove(replacedId);
    } catch (error) {
      await storage.remove(job.id);
      throw error;
    }
  }
  return { job, replacedId };
};
