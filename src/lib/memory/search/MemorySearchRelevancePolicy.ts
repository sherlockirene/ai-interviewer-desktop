/** 中文：一次 Qdrant 候选及其相似度分数。 */
export type ScoredMemoryCandidate<T> = readonly [candidate: T, score: number];

/** 中文：按当前 Embedding 路由校准的长期记忆相关度门槛。 */
export interface MemorySearchRelevancePolicy {
  /** 中文：候选进入长期上下文前必须达到的最低 Qdrant 分数。 */
  minimumScore: number;
}

/** 中文：本次相关度筛选的可观测结论，不包含查询正文或候选正文。 */
export interface MemorySearchRelevanceEvaluation<T> {
  /** 中文：通过门槛且不超过调用方 topK 的候选。 */
  candidates: Array<ScoredMemoryCandidate<T>>;
  /** 中文：拒绝整个候选集的原因；undefined 表示至少有候选通过。 */
  rejectionReason?: 'no_candidates' | 'below_minimum_score';
  /** 中文：Qdrant 返回的第一名分数，用于无正文诊断。 */
  topScore?: number;
}

/**
 * 中文：过滤不够可信的长期记忆检索结果；不发起额外模型或向量请求。
 */
export const evaluateMemorySearchRelevance = <T>(
  /** 中文：Qdrant 按相似度由高到低返回的候选。 */
  candidates: readonly ScoredMemoryCandidate<T>[],
  /** 中文：经过当前 Embedding 路由实测校准的相关度参数。 */
  policy: MemorySearchRelevancePolicy,
  /** 中文：业务层允许加入上下文的候选上限。 */
  topK: number
): MemorySearchRelevanceEvaluation<T> => {
  if (candidates.length === 0) {
    return { candidates: [], rejectionReason: 'no_candidates' };
  }

  const topScore = candidates[0][1];
  const accepted = candidates
    .filter(([, score]) => score >= policy.minimumScore)
    .slice(0, Math.max(0, topK));
  if (accepted.length === 0) {
    return {
      candidates: [],
      rejectionReason: 'below_minimum_score',
      topScore,
    };
  }

  return {
    candidates: accepted,
    topScore,
  };
};
