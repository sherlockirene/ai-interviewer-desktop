/** 中文：为知识资料检索所用的 Qdrant payload 字段创建可过滤索引。 */

const FILTERABLE_PAYLOAD_FIELDS = [
  'metadata.knowledgeBaseId',
  'metadata.documentVersion',
] as const;

/** 中文：幂等确保知识库与文件版本过滤字段具备 keyword payload 索引。 */
export const ensureQdrantPayloadIndexes = async (
  /** 中文：当前 Qdrant 服务地址，不含集合路径。 */
  qdrantUrl: string,
  /** 中文：当前 Embedding 服务商与模型对应的集合名称。 */
  collectionName: string,
  /** 中文：可替换的 HTTP 请求入口，用于隔离测试和本地服务调用。 */
  request: typeof fetch = fetch
): Promise<void> => {
  const baseUrl = qdrantUrl.replace(/\/+$/, '');
  const collectionPath = encodeURIComponent(collectionName);

  for (const fieldName of FILTERABLE_PAYLOAD_FIELDS) {
    const response = await request(
      `${baseUrl}/collections/${collectionPath}/index?wait=true`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          field_name: fieldName,
          field_schema: 'keyword',
        }),
      }
    );
    if (!response.ok) {
      throw new Error(
        `qdrant_payload_index_failed:${fieldName}:${response.status}`
      );
    }
  }
};
