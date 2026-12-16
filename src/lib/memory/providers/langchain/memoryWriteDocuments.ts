// 将持久记忆条目映射为带稳定合法向量 ID 的 LangChain 文档。
import { Document } from '@langchain/core/documents';
import { validate as isUuid, v5 as uuidV5 } from '@langchain/core/utils/uuid';
import type { MemoryEntry } from '../../types';

/** 中文：旧逻辑 ID 的固定映射空间；改变此值会造成重试生成重复向量。 */
const LEGACY_MEMORY_NAMESPACE = '9cbe4b8f-7c30-53af-a326-e58145b601c8';

/** 中文：新导入的 UUID 原样使用；旧 ID 以知识库+逻辑 ID 确定性映射。 */
const resolveVectorId = (
  /** 中文：包含稳定逻辑身份和目标知识库的原始条目。 */
  entry: MemoryEntry
): string =>
  isUuid(entry.id)
    ? entry.id
    : uuidV5(
        JSON.stringify([entry.metadata.knowledgeBaseId ?? null, entry.id]),
        LEGACY_MEMORY_NAMESPACE
      );

/** 中文：向量 ID 与逻辑 ID 分离，保留检索结果所用的原有 metadata.id。 */
export const createMemoryWriteDocuments = (
  /** 中文：由调用方冻结的完整写入清单，不在适配器内重分块。 */
  entries: MemoryEntry[]
): Document[] =>
  entries.map(
    entry =>
      new Document({
        id: resolveVectorId(entry),
        pageContent: entry.content,
        metadata: {
          ...entry.metadata,
          id: entry.id,
          kind: entry.kind,
        },
      })
  );
