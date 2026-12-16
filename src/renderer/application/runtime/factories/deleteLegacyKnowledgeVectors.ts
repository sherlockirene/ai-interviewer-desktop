import { resolveQdrantUrl } from './createVectorStore';

/** 中文：在本应用集合中删除旧资料剩余向量，保留已拆分的文件版本。 */
export const deleteLegacyKnowledgeVectors = async (
  /** 中文：原知识库及不能删除的文件版本。 */
  scope: { knowledgeBaseId: string; excludedDocumentVersions: string[] },
  /** 中文：测试可注入本机地址与请求。 */
  options: { url?: string; request?: typeof fetch } = {}
): Promise<void> => {
  const url = (options.url ?? resolveQdrantUrl()).replace(/\/$/, '');
  const request = options.request ?? fetch;
  const listing = await request(`${url}/collections`);
  if (!listing.ok) throw new Error('knowledge_vector_delete_failed');
  const payload: unknown = await listing.json();
  const collections = (payload as { result?: { collections?: unknown } })?.result?.collections;
  if (!Array.isArray(collections)) throw new Error('knowledge_vector_delete_failed');
  for (const entry of collections) {
    const name = (entry as { name?: unknown })?.name;
    if (typeof name !== 'string' || !name.startsWith('ai-interviewer-memory-')) continue;
    const filter = {
      must: [{ key: 'metadata.knowledgeBaseId', match: { value: scope.knowledgeBaseId } }],
      ...(scope.excludedDocumentVersions.length ? { must_not: [{ key: 'metadata.documentVersion', match: { any: scope.excludedDocumentVersions } }] } : {}),
    };
    const response = await request(`${url}/collections/${encodeURIComponent(name)}/points/delete?wait=true`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ filter }),
    });
    if (!response.ok) throw new Error('knowledge_vector_delete_failed');
  }
};
