import type { MemorySearchRelevancePolicy } from 'lib/memory/search/MemorySearchRelevancePolicy';

/** 中文：所有余弦向量检索共用的保守试用门槛，并非概率或跨模型精确标准。 */
export const DEFAULT_MEMORY_SEARCH_RELEVANCE_POLICY: Readonly<MemorySearchRelevancePolicy> =
  {
    minimumScore: 0.47,
  };
