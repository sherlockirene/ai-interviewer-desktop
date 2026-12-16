/** 中文：文件范围编码前缀；普通历史知识库 ID 继续保留原有语义。 */
const PREFIX = 'file-scope:';
const LEGACY_PREFIX = 'legacy-scope:';

/** 中文：历史向量中用知识库与文档版本共同定位一份资料。 */
export type KnowledgeSourceScope = {
  /** 中文：原始知识库身份。 */ knowledgeBaseId: string;
  /** 中文：原始文档内容版本。 */ documentVersion: string;
} | {
  /** 中文：旧数据所属的原知识库。 */ knowledgeBaseId: string;
  /** 中文：已知文件和未完成任务的版本，旧资料范围必须排除它们。 */ excludedDocumentVersions: string[];
};

/** 中文：在既有检索配置中安全传递文件级选择。 */
export const encodeKnowledgeSourceScope = (
  scope: KnowledgeSourceScope
): string =>
  'documentVersion' in scope
    ? PREFIX + JSON.stringify([scope.knowledgeBaseId, scope.documentVersion])
    : LEGACY_PREFIX + JSON.stringify([scope.knowledgeBaseId, scope.excludedDocumentVersions]);

/** 中文：格式不合法时返回 null；调用方不得把前缀视作普通库。 */
export const decodeKnowledgeSourceScope = (
  value: string
): KnowledgeSourceScope | null => {
  const legacy = value.startsWith(LEGACY_PREFIX);
  if (!legacy && !value.startsWith(PREFIX)) return null;
  try {
    const pair: unknown = JSON.parse(value.slice((legacy ? LEGACY_PREFIX : PREFIX).length));
    if (legacy) {
      if (!Array.isArray(pair) || pair.length !== 2 || typeof pair[0] !== 'string' || !pair[0].trim() || !Array.isArray(pair[1]) || pair[1].some(part => typeof part !== 'string' || !part.trim())) return null;
      return { knowledgeBaseId: pair[0], excludedDocumentVersions: pair[1] };
    }
    if (
      !Array.isArray(pair) ||
      pair.length !== 2 ||
      pair.some(part => typeof part !== 'string' || !part.trim())
    )
      return null;
    return { knowledgeBaseId: pair[0], documentVersion: pair[1] };
  } catch {
    return null;
  }
};

/** 中文：标记文件范围，避免损坏编码退化成旧库范围。 */
export const isKnowledgeSourceScope = (value: string): boolean =>
  value.startsWith(PREFIX) || value.startsWith(LEGACY_PREFIX);
