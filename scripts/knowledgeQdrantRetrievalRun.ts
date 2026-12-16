// 中文：通过正式 MemoryProvider 检索固定题集并生成可复核结果。
import type { MemoryProvider } from '../src/lib/memory/contracts/MemoryProvider';
import type { MemoryChunk } from '../src/lib/memory/types';
import type { BenchmarkStageTimer } from './knowledgeQdrantBenchmarkRuntime';
import {
  type KnowledgeRetrievalEvalCase,
  type KnowledgeRetrievalObservation,
  evaluateKnowledgeRetrieval,
} from './knowledgeRetrievalEval';

/** 中文：某条必需证据在扩大候选窗口中的首次命中位置。 */
export interface KnowledgeQdrantAnchorRank {
  /** 中文：评测题要求从原始资料中找回的证据文本。 */
  anchor: string;
  /** 中文：证据所在候选的 1 起始名次；扩大窗口内未找到时为空。 */
  rank: number | null;
}

/** 中文：同一批搜索结果按指定 Top-K 前缀计算出的指标。 */
export interface KnowledgeQdrantTopKComparison {
  /** 中文：本组指标使用的候选数上限。 */
  topK: number;
  /** 中文：全体题目的证据命中统计。 */
  summary: ReturnType<typeof evaluateKnowledgeRetrieval>['summary'];
  /** 中文：按开发集和留出集拆分的证据命中统计。 */
  bySplit: ReturnType<typeof evaluateKnowledgeRetrieval>['bySplit'];
}

/** 中文：单道题在正式检索入口的逐项观察结果。 */
export interface KnowledgeQdrantSearchResult {
  /** 中文：评测题稳定编号。 */
  id: string;
  /** 中文：题目属于开发集还是最终留出集。 */
  split: KnowledgeRetrievalEvalCase['split'];
  /** 中文：题目覆盖的知识主题。 */
  category: string;
  /** 中文：标注的语料可回答性。 */
  answerability: KnowledgeRetrievalEvalCase['answerability'];
  /** 中文：题目在冻结 C++ 文档中的回溯位置。 */
  sourceRef: string | null;
  /** 中文：检索调用墙钟时间，单位为毫秒。 */
  elapsedMs: number;
  /** 中文：MemoryProvider 实际返回的候选数。 */
  count: number;
  /** 中文：本次搜索请求的最大候选数，限定证据排名的检查范围。 */
  candidateLimit: number;
  /** 中文：按排名排列的候选正文片段，每段最多保留 180 个字符。 */
  candidatePreviews: string[];
  /** 中文：本题必须检索到的证据数量。 */
  requiredEvidenceCount: number;
  /** 中文：Top-K 中命中的必需证据数量。 */
  foundEvidenceCount: number;
  /** 中文：Top-K 中未命中的来源证据片段。 */
  missingAnchors: string[];
  /** 中文：每段必需证据首次出现于候选列表的 1 起始排名；未出现则为空。 */
  anchorRanks: KnowledgeQdrantAnchorRank[];
  /** 中文：全部必需证据是否都在 Top-K；无答案题为 null。 */
  completeEvidenceFound: boolean | null;
  /** 中文：结果是否严格属于本轮指定的知识库。 */
  knowledgeBaseIsolation: boolean;
  /** 中文：无答案题的前三条候选预览，供人工检查误导性内容。 */
  topCandidatePreviews?: string[];
}

/** 中文：经正式 MemoryProvider 串行检索题集并汇总来源证据命中情况。 */
export const runKnowledgeQdrantRetrievalEvaluation = async (input: {
  /** 中文：经校验且绑定到固定 C++ 语料的问题集。 */
  cases: KnowledgeRetrievalEvalCase[];
  /** 中文：实际请求中使用的 Top-K 数量。 */
  topK: number;
  /** 中文：与默认 Top-K 比较的额外候选数量。 */
  additionalTopKs?: number[];
  /** 中文：本轮导入 C++ 文档的隔离知识库 ID。 */
  knowledgeBaseId: string;
  /** 中文：应用使用的长期记忆检索 Provider。 */
  memoryProvider: Pick<MemoryProvider, 'search'>;
  /** 中文：累计记录每次正式搜索调用耗时的计时器。 */
  timer: Pick<BenchmarkStageTimer, 'measure'>;
}): Promise<{
  evaluation: ReturnType<typeof evaluateKnowledgeRetrieval>;
  /** 中文：同一次最大候选检索按不同 Top-K 前缀得到的汇总。 */
  evaluationsByTopK: KnowledgeQdrantTopKComparison[];
  searchResults: KnowledgeQdrantSearchResult[];
}> => {
  const topKs = [...new Set([input.topK, ...(input.additionalTopKs ?? [])])];
  if (topKs.some(value => !Number.isSafeInteger(value) || value < 1)) {
    throw new Error('retrieval_eval_top_k_invalid');
  }
  topKs.sort((left, right) => left - right);
  const candidateLimit = topKs.at(-1) ?? input.topK;
  const observationsByTopK = new Map<number, KnowledgeRetrievalObservation[]>(
    topKs.map(topK => [topK, []])
  );
  const searchResults: KnowledgeQdrantSearchResult[] = [];

  for (const testCase of input.cases) {
    const startedAt = performance.now();
    const results: MemoryChunk[] = await input.timer.measure(
      'memory_search_total',
      () =>
        input.memoryProvider.search({
          question: testCase.query,
          topK: candidateLimit,
          knowledgeBaseIds: [input.knowledgeBaseId],
        })
    );
    const retrievedTexts = results.map(result => result.content);
    for (const topK of topKs) {
      observationsByTopK.get(topK)?.push({
        caseId: testCase.id,
        retrievedTexts: retrievedTexts.slice(0, topK),
        knowledgeBaseIsolation: results
          .slice(0, topK)
          .every(
            result => result.metadata?.knowledgeBaseId === input.knowledgeBaseId
          ),
      });
    }
    const primaryRetrievedTexts = retrievedTexts.slice(0, input.topK);
    const knowledgeBaseIsolation = results
      .slice(0, input.topK)
      .every(
        result => result.metadata?.knowledgeBaseId === input.knowledgeBaseId
      );
    const missingAnchors = testCase.anchors.filter(
      anchor => !primaryRetrievedTexts.some(text => text.includes(anchor))
    );
    searchResults.push({
      id: testCase.id,
      split: testCase.split,
      category: testCase.category,
      answerability: testCase.answerability,
      sourceRef: testCase.sourceRef,
      elapsedMs: Math.round((performance.now() - startedAt) * 100) / 100,
      count: results.length,
      candidateLimit,
      candidatePreviews: retrievedTexts.map(text => text.slice(0, 180)),
      requiredEvidenceCount: testCase.anchors.length,
      foundEvidenceCount: testCase.anchors.length - missingAnchors.length,
      missingAnchors,
      anchorRanks: testCase.anchors.map(anchor => ({
        anchor,
        rank:
          retrievedTexts.findIndex(text => text.includes(anchor)) + 1 || null,
      })),
      completeEvidenceFound:
        testCase.answerability === 'unanswerable'
          ? null
          : missingAnchors.length === 0,
      knowledgeBaseIsolation,
      topCandidatePreviews:
        testCase.answerability === 'unanswerable'
          ? retrievedTexts.slice(0, 3).map(text => text.slice(0, 160))
          : undefined,
    });
  }

  const fullEvaluationsByTopK = topKs.map(topK => ({
    topK,
    evaluation: evaluateKnowledgeRetrieval(
      input.cases,
      observationsByTopK.get(topK) ?? []
    ),
  }));
  const evaluationsByTopK = fullEvaluationsByTopK.map(
    ({ topK, evaluation }) => ({
      topK,
      summary: evaluation.summary,
      bySplit: evaluation.bySplit,
    })
  );
  const evaluation = fullEvaluationsByTopK.find(
    item => item.topK === input.topK
  )?.evaluation;
  if (!evaluation) {
    throw new Error('retrieval_eval_primary_top_k_missing');
  }

  return {
    evaluation,
    evaluationsByTopK,
    searchResults,
  };
};
