// 中文：校验固定检索评测集，并汇总 Top-K 来源证据覆盖情况。

/** 中文：评测题是否能从冻结的知识语料中找到答案依据。 */
export type RetrievalAnswerability = 'answerable' | 'unanswerable';

/** 中文：题目用于调参与最终验收的固定数据划分。 */
export type RetrievalEvalSplit = 'development' | 'holdout';

/** 中文：单道检索评测题及其人工核对的来源证据。 */
export interface KnowledgeRetrievalEvalCase {
  /** 中文：跨版本保持稳定的评测题编号。 */
  id: string;
  /** 中文：题目仅用于开发集调参或最终留出集验收。 */
  split: RetrievalEvalSplit;
  /** 中文：题目覆盖的 C++ 知识主题。 */
  category: string;
  /** 中文：用自然面试问法表达的检索查询。 */
  query: string;
  /** 中文：标明语料是否包含回答该问题的证据。 */
  answerability: RetrievalAnswerability;
  /** 中文：Top-K 结果必须包含的原文证据片段。 */
  anchors: string[];
  /** 中文：可回到语料来源的专题与原问答编号；无答案题为空。 */
  sourceRef: string | null;
}

/** 中文：锁定语料身份和题目定义的检索评测清单。 */
export interface KnowledgeRetrievalEvalManifest {
  /** 中文：评测数据格式版本。 */
  version: 1;
  /** 中文：用于防止误用不同内容语料的 SHA-256。 */
  corpusSha256: string;
  /** 中文：正式检索入口固定返回的候选数量。 */
  topK: number;
  /** 中文：固定且经人工核对的评测题列表。 */
  cases: KnowledgeRetrievalEvalCase[];
}

/** 中文：一题经过正式检索入口后的候选内容与范围隔离结果。 */
export interface KnowledgeRetrievalObservation {
  /** 中文：对应评测题的稳定编号。 */
  caseId: string;
  /** 中文：正式检索入口返回的 Top-K 文本。 */
  retrievedTexts: string[];
  /** 中文：所有命中是否都属于本轮目标知识库。 */
  knowledgeBaseIsolation: boolean;
}

/** 中文：验证题集结构，阻止重复编号和缺少证据的可回答题。 */
export const parseKnowledgeRetrievalManifest = (
  /** 中文：从评测 JSON 文件解析得到的未信任对象。 */
  input: unknown
): KnowledgeRetrievalEvalManifest => {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new Error('retrieval_eval_manifest_invalid');
  }
  const manifest = input as Record<string, unknown>;
  if (
    manifest.version !== 1 ||
    typeof manifest.corpusSha256 !== 'string' ||
    !/^[a-f0-9]{64}$/i.test(manifest.corpusSha256) ||
    !Number.isSafeInteger(manifest.topK) ||
    (manifest.topK as number) < 1 ||
    !Array.isArray(manifest.cases)
  ) {
    throw new Error('retrieval_eval_manifest_invalid');
  }

  const ids = new Set<string>();
  const cases: KnowledgeRetrievalEvalCase[] = [];
  for (const value of manifest.cases) {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      throw new Error('retrieval_eval_case_invalid');
    }
    const candidate = value as Record<string, unknown>;
    if (
      typeof candidate.id !== 'string' ||
      candidate.id.trim().length === 0 ||
      ids.has(candidate.id) ||
      (candidate.split !== 'development' && candidate.split !== 'holdout') ||
      typeof candidate.category !== 'string' ||
      candidate.category.trim().length === 0 ||
      typeof candidate.query !== 'string' ||
      candidate.query.trim().length === 0 ||
      (candidate.answerability !== 'answerable' &&
        candidate.answerability !== 'unanswerable') ||
      !Array.isArray(candidate.anchors) ||
      !candidate.anchors.every(
        anchor => typeof anchor === 'string' && anchor.trim().length > 0
      ) ||
      (candidate.sourceRef !== null && typeof candidate.sourceRef !== 'string')
    ) {
      if (typeof candidate.id === 'string' && ids.has(candidate.id)) {
        throw new Error('retrieval_eval_case_id_duplicate');
      }
      throw new Error('retrieval_eval_case_invalid');
    }
    const anchors = candidate.anchors as string[];
    if (
      (candidate.answerability === 'answerable' &&
        (anchors.length === 0 ||
          typeof candidate.sourceRef !== 'string' ||
          candidate.sourceRef.trim().length === 0)) ||
      (candidate.answerability === 'unanswerable' &&
        (anchors.length > 0 || candidate.sourceRef !== null))
    ) {
      throw new Error('retrieval_eval_answerability_anchor_mismatch');
    }
    if (new Set(anchors).size !== anchors.length) {
      throw new Error('retrieval_eval_anchor_duplicate');
    }
    ids.add(candidate.id);
    cases.push({
      id: candidate.id,
      split: candidate.split,
      category: candidate.category,
      query: candidate.query,
      answerability: candidate.answerability,
      anchors: [...anchors],
      sourceRef: candidate.sourceRef,
    });
  }

  return {
    version: 1,
    corpusSha256: manifest.corpusSha256,
    topK: manifest.topK as number,
    cases,
  };
};

/** 中文：单题命中情况，明确区分证据召回与无答案题的候选观察。 */
export interface KnowledgeRetrievalCaseResult {
  /** 中文：评测题稳定编号。 */
  caseId: string;
  /** 中文：题目所属的数据划分。 */
  split: RetrievalEvalSplit;
  /** 中文：题目是否应能从语料回答。 */
  answerability: RetrievalAnswerability;
  /** 中文：要求命中的来源证据数量。 */
  requiredEvidenceCount: number;
  /** 中文：Top-K 中命中的来源证据数量。 */
  foundEvidenceCount: number;
  /** 中文：Top-K 中未找到的来源证据。 */
  missingAnchors: string[];
  /** 中文：全部所需证据是否都进入 Top-K；无答案题为 null。 */
  completeEvidenceFound: boolean | null;
  /** 中文：正式检索入口实际返回的候选数量。 */
  retrievedCount: number;
  /** 中文：候选结果是否都处于当前选中的资料范围。 */
  knowledgeBaseIsolation: boolean;
}

/** 中文：评测汇总，覆盖率只针对语料有答案的题目。 */
export interface KnowledgeRetrievalSummary {
  /** 中文：语料有答案的题目数。 */
  answerableQueryCount: number;
  /** 中文：人工标记为必须找到的证据总数。 */
  requiredEvidenceCount: number;
  /** 中文：Top-K 找到的必需证据数。 */
  foundEvidenceCount: number;
  /** 中文：必需证据命中数除以必需证据总数。 */
  evidenceRecallAtK: number;
  /** 中文：全部必需证据均进入 Top-K 的题目数。 */
  completeEvidenceQueryCount: number;
  /** 中文：完整命中题数除以可回答题目数。 */
  completeEvidenceRateAtK: number;
  /** 中文：语料无答案、用于检查误导性候选的题目数。 */
  unanswerableQueryCount: number;
  /** 中文：返回了其他知识库内容的题目数。 */
  knowledgeBaseLeakCount: number;
}

/** 中文：按精确来源锚点评估正式检索结果，不把命中率当生成正确率。 */
export const evaluateKnowledgeRetrieval = (
  /** 中文：经校验的固定查询和来源证据。 */
  cases: KnowledgeRetrievalEvalCase[],
  /** 中文：每道查询对应的正式检索结果。 */
  observations: KnowledgeRetrievalObservation[]
): {
  summary: KnowledgeRetrievalSummary;
  bySplit: Record<RetrievalEvalSplit, KnowledgeRetrievalSummary>;
  perCase: KnowledgeRetrievalCaseResult[];
} => {
  const observationById = new Map<string, KnowledgeRetrievalObservation>();
  for (const observation of observations) {
    if (observationById.has(observation.caseId)) {
      throw new Error('retrieval_eval_observation_duplicate');
    }
    observationById.set(observation.caseId, observation);
  }
  if (
    cases.length !== observations.length ||
    cases.some(item => !observationById.has(item.id))
  ) {
    throw new Error('retrieval_eval_observation_mismatch');
  }

  const perCase = cases.map(item => {
    const observation = observationById.get(item.id);
    if (!observation) throw new Error('retrieval_eval_observation_missing');
    const missingAnchors = item.anchors.filter(
      anchor => !observation.retrievedTexts.some(text => text.includes(anchor))
    );
    const completeEvidenceFound =
      item.answerability === 'unanswerable'
        ? null
        : missingAnchors.length === 0;
    return {
      caseId: item.id,
      split: item.split,
      answerability: item.answerability,
      requiredEvidenceCount: item.anchors.length,
      foundEvidenceCount: item.anchors.length - missingAnchors.length,
      missingAnchors,
      completeEvidenceFound,
      retrievedCount: observation.retrievedTexts.length,
      knowledgeBaseIsolation: observation.knowledgeBaseIsolation,
    };
  });
  const summarize = (
    rows: KnowledgeRetrievalCaseResult[]
  ): KnowledgeRetrievalSummary => {
    const answerableResults = rows.filter(
      item => item.answerability === 'answerable'
    );
    const requiredEvidenceCount = answerableResults.reduce(
      (total, item) => total + item.requiredEvidenceCount,
      0
    );
    const foundEvidenceCount = answerableResults.reduce(
      (total, item) => total + item.foundEvidenceCount,
      0
    );
    const completeEvidenceQueryCount = answerableResults.filter(
      item => item.completeEvidenceFound === true
    ).length;
    const unanswerableQueryCount = rows.filter(
      item => item.answerability === 'unanswerable'
    ).length;

    return {
      answerableQueryCount: answerableResults.length,
      requiredEvidenceCount,
      foundEvidenceCount,
      evidenceRecallAtK:
        requiredEvidenceCount === 0
          ? 0
          : foundEvidenceCount / requiredEvidenceCount,
      completeEvidenceQueryCount,
      completeEvidenceRateAtK:
        answerableResults.length === 0
          ? 0
          : completeEvidenceQueryCount / answerableResults.length,
      unanswerableQueryCount,
      knowledgeBaseLeakCount: rows.filter(item => !item.knowledgeBaseIsolation)
        .length,
    };
  };

  return {
    summary: summarize(perCase),
    bySplit: {
      development: summarize(
        perCase.filter(item => item.split === 'development')
      ),
      holdout: summarize(perCase.filter(item => item.split === 'holdout')),
    },
    perCase,
  };
};
