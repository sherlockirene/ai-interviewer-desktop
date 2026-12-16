// 中文：隔离 LangChain 文档与应用长期记忆契约之间的纯数据映射。
import type { KnowledgeDocumentContentKind } from 'shared/documents/knowledgeDocumentStructureTypes';
import {
  decodeKnowledgeSourceScope,
  isKnowledgeSourceScope,
  type KnowledgeSourceScope,
} from '../../knowledgeSourceScope';
import type { MemoryChunk } from '../../types';

/** 中文：LangChain 检索器或向量存储返回的文档形状。 */
export interface LangChainDocumentLike {
  /** 中文：命中的原始文档正文。 */
  pageContent: string;
  /** 中文：向量检索返回的原始相似度；无分数的检索器可省略。 */
  score?: number;
  /** 中文：向量数据库返回的未知来源字段；映射时逐项校验。 */
  metadata?: Record<string, unknown>;
}

/** 中文：传递给支持过滤条件的 LangChain 向量查询。 */
export interface LangChainVectorFilter {
  /** 中文：所有条件必须同时匹配。 */
  must?: Array<LangChainVectorCondition | LangChainVectorFilter>;
  /** 中文：至少满足一个条件，用于组合历史库与文件版本。 */
  should?: Array<LangChainVectorCondition | LangChainVectorFilter>;
  /** 中文：这些条件均不得匹配，供历史数据排除已知文档。 */
  must_not?: Array<LangChainVectorCondition | LangChainVectorFilter>;
}

/** 中文：Qdrant 按元数据精确匹配的条件。 */
export interface LangChainVectorCondition {
  /** 中文：待匹配的元数据键。 */ key: string;
  /** 中文：允许匹配的字段值。 */ match: { any: string[] };
}

/** 中文：历史库内已发布且被用户勾选的单份文档版本。 */
export interface KnowledgeDocumentScope {
  /** 中文：向量中保存的原知识库身份。 */ knowledgeBaseId: string;
  /** 中文：向量中保存的正文版本。 */ documentVersion: string;
}

/** 中文：将 LangChain 文档按原顺序转换成可用的记忆结果。 */
export const mapDocumentsToChunks = (
  /** 中文：向量检索按相关度排序后的来源文档。 */
  documents: LangChainDocumentLike[]
): MemoryChunk[] => {
  const chunks: MemoryChunk[] = [];
  let index = 0;

  for (const document of documents) {
    const chunk = toMemoryChunk(document, index);
    if (chunk) chunks.push(chunk);
    index += 1;
  }
  return chunks;
};

/** 中文：构建在向量检索前应用的知识库过滤器。 */
export const buildKnowledgeBaseVectorFilter = (
  /** 中文：允许检索的知识库 ID；未提供表示不过滤。 */
  knowledgeBaseIds?: string[],
  /** 中文：限制到已发布的文件版本；省略时保留旧版检索行为。 */
  documents?: KnowledgeSourceScope[]
): LangChainVectorFilter | undefined => {
  const ids = normalizeKnowledgeBaseIds(knowledgeBaseIds);
  if (documents === undefined && ids.some(isKnowledgeSourceScope)) {
    const scopes = ids
      .map(decodeKnowledgeSourceScope)
      .filter((scope): scope is KnowledgeSourceScope => scope !== null);
    return buildKnowledgeBaseVectorFilter(
      ids.filter(id => !isKnowledgeSourceScope(id)),
      scopes
    );
  }
  if (documents !== undefined) {
    const groups = new Map<string, Set<string>>();
    const residual: LangChainVectorFilter[] = [];
    for (const document of documents) {
      const id = document.knowledgeBaseId.trim();
      if ('excludedDocumentVersions' in document) {
        if (id) residual.push({ must: [{ key: 'metadata.knowledgeBaseId', match: { any: [id] } }], ...(document.excludedDocumentVersions.length ? { must_not: [{ key: 'metadata.documentVersion', match: { any: document.excludedDocumentVersions } }] } : {}) });
        continue;
      }
      const version = document.documentVersion.trim();
      if (!id || !version) continue;
      const versions = groups.get(id) ?? new Set<string>();
      versions.add(version);
      groups.set(id, versions);
    }
    const should: Array<LangChainVectorCondition | LangChainVectorFilter> = [];
    if (ids.length)
      should.push({ key: 'metadata.knowledgeBaseId', match: { any: ids } });
    for (const [id, versions] of groups) {
      should.push({
        must: [
          { key: 'metadata.knowledgeBaseId', match: { any: [id] } },
          { key: 'metadata.documentVersion', match: { any: [...versions] } },
        ],
      });
    }
    should.push(...residual);
    // 中文：显式空范围必须匹配不到任何数据，不能降级为无过滤查询。
    return should.length
      ? { should }
      : { must: [{ key: 'metadata.knowledgeBaseId', match: { any: [] } }] };
  }
  if (ids.length === 0) return undefined;
  return {
    must: [
      {
        key: 'metadata.knowledgeBaseId',
        match: { any: ids },
      },
    ],
  };
};

/** 中文：去除空白和重复知识库 ID，保持用户给定的优先顺序。 */
export const normalizeKnowledgeBaseIds = (
  /** 中文：调用方当前启用的知识库 ID 列表。 */
  knowledgeBaseIds?: string[]
): string[] => {
  if (!knowledgeBaseIds) return [];
  return Array.from(
    new Set(knowledgeBaseIds.map(id => id.trim()).filter(id => id.length > 0))
  );
};

/** 中文：在 Provider 不支持预过滤时本地执行同一知识库隔离规则。 */
export const filterDocumentsByKnowledgeBase = (
  /** 中文：Retriever 或向量存储返回的候选文档。 */
  documents: LangChainDocumentLike[],
  /** 中文：允许进入结果的知识库 ID；未提供表示不过滤。 */
  knowledgeBaseIds?: string[]
): LangChainDocumentLike[] => {
  if (!knowledgeBaseIds) return documents;
  if (knowledgeBaseIds.length === 0) return [];
  const allowed = new Set(knowledgeBaseIds);
  const scopes = knowledgeBaseIds
    .map(decodeKnowledgeSourceScope)
    .filter((scope): scope is KnowledgeSourceScope => scope !== null);
  const filtered: LangChainDocumentLike[] = [];
  for (const document of documents) {
    const id = readString(document.metadata?.knowledgeBaseId);
    const version = readString(document.metadata?.documentVersion);
    if (
      id &&
      (allowed.has(id) ||
        scopes.some(
          scope => scope.knowledgeBaseId === id && ('documentVersion' in scope
            ? scope.documentVersion === version
            : version === null || !scope.excludedDocumentVersions.includes(version))
        ))
    )
      filtered.push(document);
  }
  return filtered;
};

/** 中文：去除空正文并恢复可追溯的记忆来源元数据。 */
const toMemoryChunk = (
  /** 中文：原始检索文档。 */
  document: LangChainDocumentLike,
  /** 中文：当前候选项的稳定顺序后备值。 */
  index: number
): MemoryChunk | null => {
  const content = document.pageContent.trim();
  if (content.length === 0) return null;
  const metadata = normalizeMetadata(document.metadata);
  return {
    id: resolveChunkId(document.metadata, index),
    content,
    ...(Number.isFinite(document.score) ? { score: document.score } : {}),
    metadata: metadata ?? undefined,
  };
};

/** 中文：从向量数据库不可信元数据中只读取已知字段。 */
const normalizeMetadata = (
  /** 中文：底层 Provider 返回的任意元数据。 */
  metadata?: Record<string, unknown>
): MemoryChunk['metadata'] | null => {
  if (!metadata) return null;

  const source = readString(metadata.source);
  const tags = readStringArray(metadata.tags);
  const createdAt = readString(metadata.createdAt);
  const knowledgeBaseId = readString(metadata.knowledgeBaseId);
  const documentVersion = readString(metadata.documentVersion);
  const pageNumber = readNonNegativeInteger(metadata.pageNumber);
  const ordinal = readNonNegativeInteger(metadata.ordinal);
  const sourceBlockId = readString(metadata.sourceBlockId);
  const sourceStart = readNonNegativeInteger(metadata.sourceStart);
  const sourceEnd = readNonNegativeInteger(metadata.sourceEnd);
  const method = readString(metadata.method);
  const sectionPath = readStringArray(metadata.sectionPath);
  const contentKind = readContentKind(metadata.contentKind);
  const codeLanguage = readString(metadata.codeLanguage);

  if (
    !source &&
    !tags &&
    !createdAt &&
    !knowledgeBaseId &&
    !documentVersion &&
    pageNumber === null &&
    ordinal === null &&
    !sourceBlockId &&
    sourceStart === null &&
    sourceEnd === null &&
    !method &&
    !sectionPath &&
    !contentKind &&
    !codeLanguage
  ) {
    return null;
  }

  return {
    ...(source ? { source } : {}),
    ...(tags ? { tags } : {}),
    ...(createdAt ? { createdAt } : {}),
    ...(knowledgeBaseId ? { knowledgeBaseId } : {}),
    ...(documentVersion ? { documentVersion } : {}),
    ...(pageNumber !== null ? { pageNumber } : {}),
    ...(ordinal !== null ? { ordinal } : {}),
    ...(sourceBlockId ? { sourceBlockId } : {}),
    ...(sourceStart !== null ? { sourceStart } : {}),
    ...(sourceEnd !== null ? { sourceEnd } : {}),
    ...(method ? { method } : {}),
    ...(sectionPath ? { sectionPath } : {}),
    ...(contentKind ? { contentKind } : {}),
    ...(codeLanguage ? { codeLanguage } : {}),
  };
};

/** 中文：优先使用 Provider 原 ID，否则生成请求内的确定性后备 ID。 */
const resolveChunkId = (
  /** 中文：包含 Provider 可能返回的逻辑身份和来源名。 */
  metadata: Record<string, unknown> | undefined,
  /** 中文：当前候选文档在响应中的顺序。 */
  index: number
): string => {
  const id = metadata ? readString(metadata.id) : null;
  if (id) return id;
  const source = metadata ? readString(metadata.source) : null;
  if (source) return `${source}-${index + 1}`;
  return `memory-${index + 1}`;
};

const readString = (
  /** 中文：向量数据库返回的候选字符串元数据。 */
  value: unknown
): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const readStringArray = (
  /** 中文：向量数据库返回的候选字符串数组元数据。 */
  value: unknown
): string[] | null => {
  if (!Array.isArray(value)) return null;
  const items: string[] = [];
  for (const item of value) {
    if (typeof item === 'string' && item.trim().length > 0) {
      items.push(item.trim());
    }
  }
  return items.length > 0 ? items : null;
};

/** 中文：读取可安全序列化且非负的整数来源字段。 */
const readNonNegativeInteger = (
  /** 中文：向量数据库返回的候选数值元数据。 */
  value: unknown
): number | null =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;

/** 中文：只接受已知内容类型，忽略旧 Provider 中的任意元数据值。 */
const readContentKind = (
  /** 中文：向量数据库返回的候选结构类型元数据。 */
  value: unknown
): KnowledgeDocumentContentKind | null =>
  value === 'prose' ||
  value === 'question_answer' ||
  value === 'code' ||
  value === 'table'
    ? value
    : null;
