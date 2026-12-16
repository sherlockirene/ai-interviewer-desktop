import type { KnowledgeImportJob } from 'shared/documents/knowledgeImportTypes';
import { resolveQdrantUrl } from './createVectorStore';

/** 中文：使用任务清单删除文件的稳定分块，绝不删除共用集合。 */
export const deleteKnowledgeDocumentVectors = async (
  /** 中文：包含冻结集合名和可重试分块身份的导入任务。 */
  job: KnowledgeImportJob,
  /** 中文：可注入连接与请求以隔离测试。 */
  options: { url?: string; request?: typeof fetch } = {}
): Promise<void> => {
  const ids = job.chunks.map(chunk => chunk.id);
  if (!ids.length || !job.chunks.some(chunk => chunk.attempts > 0)) return;
  const url = (options.url ?? resolveQdrantUrl()).replace(/\/$/, '');
  const request = options.request ?? fetch;
  const collectionUrl = `${url}/collections/${encodeURIComponent(job.embedding.collectionName)}`;
  const result = await request(
    `${collectionUrl}/points/delete?wait=true`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ points: ids }),
    }
  );
  if (result.ok) return;
  // 中文：仅在 Qdrant 明确确认集合不存在时视为已清理，避免代理或接口异常误删记录。
  if (result.status === 404) {
    const collection = await request(collectionUrl);
    if (collection.status === 404) {
      const body = await collection.json().catch(() => null) as { status?: { error?: string } } | null;
      if (body?.status?.error === `Not found: Collection \`${job.embedding.collectionName}\` doesn't exist!`) return;
    }
  }
  throw new Error('knowledge_vector_delete_failed');
};
