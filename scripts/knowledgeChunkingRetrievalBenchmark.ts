// 中文：使用本机 Ollama 对比旧版与结构感知分块的固定检索样本；不会访问云端。
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createKnowledgeImportChunks } from '../src/shared/documents/knowledgeImportChunks';
import type { DocumentExtraction } from '../src/shared/documents/types';

/** 中文：冻结的独立查询及其在语料中的人工核验证据。 */
interface EvalQuestion {
  /** 中文：稳定的评测题目编号。 */
  id: string;
  /** 中文：不照抄来源答案正文的查询表达。 */
  query: string;
  /** 中文：Top-K 结果必须包含的来源证据短语。 */
  anchors: string[];
}

/** 中文：统一成可检索正文；旧版分块不包含结构类别。 */
interface EvalChunk {
  /** 中文：实际参与向量检索的文本。 */
  text: string;
  /** 中文：新版的结构类别；旧版不具备此字段。 */
  kind?: string;
}

/** 中文：评测用问题与人工核验的来源证据锚点。 */
const QUESTIONS: EvalQuestion[] = [
  {
    id: 'move-transfer',
    query: 'std::move 本身会搬走对象资源，还是要看后续调用哪个函数？',
    anchors: ['是否转移资源取决于后续选中的构造、赋值或其他函数实现'],
  },
  {
    id: 'vector-reallocation',
    query: 'vector 扩容后，之前保存的元素地址、引用和迭代器还可继续使用吗？',
    anchors: ['指向旧元素的引用、指针和迭代器全部失效'],
  },
  {
    id: 'abi-extern-c',
    query:
      'extern C 会把 C++ 参数类型转成 C 类型吗？std::string 能因此安全跨语言传递吗？',
    anchors: ['不会把 C++ 参数类型转换成其他语言可识别的类型'],
  },
  {
    id: 'strong-guarantee',
    query: '批量变更中途失败时，强异常保证要求调用前的什么状态保持不变？',
    anchors: ['可观察状态保持调用前的值'],
  },
  {
    id: 'aba-tag',
    query: '给指针加版本 tag 后为什么仍不能直接读 p->next？',
    anchors: ['tag 扩大 CAS 比较的身份信息', '却没有保持 p 所指对象存活'],
  },
  {
    id: 'condition-predicate',
    query: 'condition_variable 醒来后为什么还要持锁重查队列条件？',
    anchors: ['等待可能虚假唤醒', '谓词重检与后续取走操作必须处于同一临界区'],
  },
  {
    id: 'queue-close',
    query: '关闭阻塞队列时，已接受但未消费的工作是否要丢弃？',
    anchors: ['已经接受的元素仍可出队', '只有队列已关闭且为空才返回 closed'],
  },
  {
    id: 'spsc-slot-reuse',
    query: 'SPSC 消费者清理槽位后，生产者凭什么知道可以重新构造？',
    anchors: [
      '消费者才 release 推进 `read`',
      '生产者 acquire 观察到允许该槽位重用的推进',
    ],
  },
  {
    id: 'tcp-framing',
    query: 'TCP 接收端应该依据什么判断一条应用消息已经收完整？',
    anchors: ['TCP 提供有序字节流', '长度前缀协议要先收齐头部'],
  },
  {
    id: 'epoll-et',
    query: 'epoll ET 只读走部分数据就再次等待，可能发生什么？',
    anchors: ['剩余可读数据可能不再触发通知', '继续非阻塞读取到 EAGAIN'],
  },
  {
    id: 'abi-table',
    query: 'ABI 中源码 API、语言链接、符号编码与绑定、调用约定分别如何验证？',
    anchors: ['源码 API', '语言链接', '目标 psABI 与生成代码'],
  },
  {
    id: 'no-answer-python',
    query: 'C++20 标准规定 Python GIL 如何调度多线程吗？',
    anchors: [],
  },
];

/** 中文：旧版每 384 个 Unicode 字符截断的逻辑复现，不产生持久化写入。 */
const createLegacyChunks = (
  /** 中文：待处理的完整原文。 */
  text: string,
  /** 中文：旧版固定使用的单块字符上限。 */
  maxChunkCharacters: number
): EvalChunk[] =>
  text
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .flatMap(paragraph => {
      const characters = Array.from(paragraph.trim());
      const chunks: EvalChunk[] = [];
      for (
        let start = 0;
        start < characters.length;
        start += maxChunkCharacters
      ) {
        chunks.push({
          text: characters.slice(start, start + maxChunkCharacters).join(''),
        });
      }
      return chunks;
    });

/** 中文：确认 Embedding 服务地址只指向本机，阻止测试语料外发。 */
const resolveLocalOllamaUrl = (
  /** 中文：仅接受 loopback 主机的 Ollama 地址。 */
  configuredUrl: string
): URL => {
  const url = new URL(configuredUrl);
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {
    throw new Error('knowledge_benchmark_ollama_must_be_local');
  }
  return url;
};

/** 中文：逐批调用本机 Embedding，输入顺序与返回向量顺序一致。 */
const embedManyLocally = async (
  /** 中文：本机 Ollama 的 API 地址。 */
  ollamaUrl: URL,
  /** 中文：固定版本的本地 Embedding 模型名称。 */
  model: string,
  /** 中文：按旧版、新版、查询顺序排列的文本。 */
  inputs: string[]
): Promise<number[][]> => {
  const vectors: number[][] = [];
  const batchSize = 32;
  for (let offset = 0; offset < inputs.length; offset += batchSize) {
    const batch = inputs.slice(offset, offset + batchSize);
    const response = await fetch(new URL('/api/embed', ollamaUrl), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, input: batch }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) {
      throw new Error(
        `knowledge_benchmark_embedding_failed:${response.status}`
      );
    }
    const payload = (await response.json()) as { embeddings?: number[][] };
    if (!payload.embeddings || payload.embeddings.length !== batch.length) {
      throw new Error('knowledge_benchmark_embedding_count_mismatch');
    }
    vectors.push(...payload.embeddings);
    if (
      (offset / batchSize + 1) % 10 === 0 ||
      offset + batchSize >= inputs.length
    ) {
      console.log(
        `本机 Embedding：${Math.min(offset + batchSize, inputs.length)}/${inputs.length}`
      );
    }
  }
  return vectors;
};

/** 中文：与应用 InMemoryVectorStore 相同的余弦相似度计算。 */
const cosineSimilarity = (
  /** 中文：当前查询向量。 */
  left: number[],
  /** 中文：候选知识块向量。 */
  right: number[]
): number => {
  let dot = 0;
  let leftMagnitude = 0;
  let rightMagnitude = 0;
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const leftValue = left[index] ?? 0;
    const rightValue = right[index] ?? 0;
    dot += leftValue * rightValue;
    leftMagnitude += leftValue * leftValue;
    rightMagnitude += rightValue * rightValue;
  }
  if (leftMagnitude === 0 || rightMagnitude === 0) return 0;
  return dot / (Math.sqrt(leftMagnitude) * Math.sqrt(rightMagnitude));
};

/** 中文：计算 Top-K 证据锚点命中、完整命中题数和无答案题最高分。 */
const summarizeRetrieval = (
  /** 中文：带来源证据锚点的固定查询列表。 */
  questions: EvalQuestion[],
  /** 中文：对应题目顺序排列的 Embedding 向量。 */
  queryVectors: number[][],
  /** 中文：参与检索的知识块及其向量。 */
  chunks: EvalChunk[],
  /** 中文：知识块按相同顺序排列的 Embedding 向量。 */
  chunkVectors: number[][],
  /** 中文：单题返回的相似度候选上限。 */
  topK: number
) => {
  const rows = questions.map((question, index) => {
    const queryVector = queryVectors[index] ?? [];
    const top = chunkVectors
      .map((vector, chunkIndex) => ({
        chunkIndex,
        score: cosineSimilarity(queryVector, vector),
      }))
      .sort((left, right) => right.score - left.score)
      .slice(0, topK);
    const resultTexts = top.map(
      result => chunks[result.chunkIndex]?.text ?? ''
    );
    const hitCount = question.anchors.filter(anchor =>
      resultTexts.some(resultText => resultText.includes(anchor))
    ).length;
    return {
      id: question.id,
      anchors: question.anchors.length,
      hits: hitCount,
      complete:
        question.anchors.length > 0 && hitCount === question.anchors.length,
      top1Similarity: top[0]?.score ?? 0,
      firstEvidenceRank:
        question.anchors.length === 0
          ? null
          : Math.min(
              ...question.anchors
                .map(
                  anchor =>
                    top.findIndex(result =>
                      (chunks[result.chunkIndex]?.text ?? '').includes(anchor)
                    ) + 1
                )
                .filter(rank => rank > 0),
              Number.POSITIVE_INFINITY
            ),
    };
  });
  const supportedRows = rows.filter(row => row.anchors > 0);
  const hitAnchors = supportedRows.reduce((sum, row) => sum + row.hits, 0);
  const anchorCount = supportedRows.reduce((sum, row) => sum + row.anchors, 0);
  const noAnswer = rows.find(row => row.anchors === 0);
  return {
    questionsWithEvidence: supportedRows.length,
    completeEvidenceAtTopK: `${supportedRows.filter(row => row.complete).length}/${supportedRows.length}`,
    anchorRecallAtTopK: `${hitAnchors}/${anchorCount}`,
    noAnswerTop1Similarity: noAnswer?.top1Similarity ?? null,
    perQuestion: rows,
  };
};

/** 中文：读取基准语料、复现两种分块並串行执行本机检索对照。 */
const main = async (): Promise<void> => {
  const maxChunkCharacters = 384;
  const topK = 5;
  const model = 'embeddinggemma:latest';
  const ollamaUrl = resolveLocalOllamaUrl(
    process.env.OLLAMA_BASE_URL ?? 'http://127.0.0.1:11434'
  );
  const corpusPath = resolve(
    process.cwd(),
    '../docs/benchmarks/cpp-rag-candidate/C++面试知识库-含上下文.md'
  );
  const text = readFileSync(corpusPath, 'utf8');
  const document: DocumentExtraction = {
    id: 'cpp-interview-corpus-v1',
    text,
    pages: [
      {
        pageNumber: 1,
        text,
        status: 'text',
        method: 'text',
        blocks: [
          {
            id: 'cpp-interview-corpus-v1:block:1',
            pageNumber: 1,
            text,
            method: 'text',
          },
        ],
      },
    ],
    source: {
      name: 'C++面试知识库-含上下文.md',
      mimeType: 'text/markdown',
      format: 'md',
      byteLength: Buffer.byteLength(text),
    },
    warnings: [],
    completeness: 'complete',
  };
  const legacyChunks = createLegacyChunks(text, maxChunkCharacters);
  const structureChunks = createKnowledgeImportChunks({
    knowledgeBaseId: 'local-evaluation',
    document,
    maxChunkCharacters,
  }).map(chunk => ({ text: chunk.text, kind: chunk.contentKind }));
  const inputs = [
    ...legacyChunks.map(chunk => chunk.text),
    ...structureChunks.map(chunk => chunk.text),
    ...QUESTIONS.map(question => question.query),
  ];
  console.log(
    JSON.stringify(
      {
        model,
        ollama: ollamaUrl.origin,
        maxChunkCharacters,
        topK,
        legacyChunkCount: legacyChunks.length,
        structureChunkCount: structureChunks.length,
        questionCount: QUESTIONS.length,
      },
      null,
      2
    )
  );
  const vectors = await embedManyLocally(ollamaUrl, model, inputs);
  const legacyOffset = legacyChunks.length;
  const structureOffset = legacyOffset + structureChunks.length;
  const queryVectors = vectors.slice(structureOffset);
  const legacyResult = summarizeRetrieval(
    QUESTIONS,
    queryVectors,
    legacyChunks,
    vectors.slice(0, legacyOffset),
    topK
  );
  const structureResult = summarizeRetrieval(
    QUESTIONS,
    queryVectors,
    structureChunks,
    vectors.slice(legacyOffset, structureOffset),
    topK
  );
  console.log(
    JSON.stringify(
      { legacy: legacyResult, structure: structureResult },
      null,
      2
    )
  );
};

void main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
