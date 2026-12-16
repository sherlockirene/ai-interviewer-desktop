import { createHash, randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { extractDocument } from '../src/lib/file/documentExtraction';
import { createMemoryWriteDocuments } from '../src/lib/memory/providers/langchain/memoryWriteDocuments';
import { createVectorStore } from '../src/renderer/application/runtime/factories/createVectorStore';
import { createKnowledgeImportChunks } from '../src/shared/documents/knowledgeImportChunks';
import {
  createLocalEmbeddingProvider,
  createStageTimer,
  listCollectionNames,
} from './knowledgeQdrantBenchmarkRuntime';
import { parseKnowledgeRetrievalManifest } from './knowledgeRetrievalEval';

/** 中文：一条固定评测问题及其来源证据；无答案问题不提供锚点。 */
type Case = {
  /** 中文：稳定题号。 */ id: string;
  /** 中文：对应的资料集合。 */ corpus: string;
  /** 中文：开发集用于选门槛，留出集只用于验证。 */ split:
    | 'development'
    | 'holdout';
  /** 中文：模拟用户的检索问题。 */ query: string;
  /** 中文：资料是否包含可以回答该问题的内容。 */ answerability:
    | 'answerable'
    | 'unanswerable';
  /** 中文：判断可回答题证据是否进入候选的原文锚点。 */ anchors: string[];
};
/** 中文：单个候选的原始余弦分数和逐条证据命中结果。 */
type CandidateObservation = {
  /** 中文：Qdrant 返回的原始相似度分数。 */ score: number;
  /** 中文：与评测题锚点按顺序对应的命中标记。 */ anchorHits: boolean[];
};
/** 中文：单题在一个模型和指定资料范围内的检索观测。 */
type Observation = Case & {
  /** 中文：按 Qdrant 返回顺序记录的候选。 */ candidates: CandidateObservation[];
};
const extra: Case[] = [
  {
    id: 'react-local',
    corpus: 'react',
    split: 'development',
    query:
      'Why does changing a local variable fail to update the React component?',
    answerability: 'answerable',
    anchors: ["Changes to local variables won't trigger renders"],
  },
  {
    id: 'react-usestate',
    corpus: 'react',
    split: 'development',
    query: 'What values does React useState return?',
    answerability: 'answerable',
    anchors: ['state setter function'],
  },
  {
    id: 'react-hooks',
    corpus: 'react',
    split: 'holdout',
    query: 'Why must hooks keep the same order between component renders?',
    answerability: 'answerable',
    anchors: ['rely on a stable call order'],
  },
  {
    id: 'react-isolation',
    corpus: 'react',
    split: 'holdout',
    query: 'Do two instances of the same React component share state?',
    answerability: 'answerable',
    anchors: ['each copy will have completely isolated state'],
  },
  {
    id: 'react-top',
    corpus: 'react',
    split: 'holdout',
    query: 'Where should React hooks be invoked in components?',
    answerability: 'answerable',
    anchors: ['only call Hooks at the top level'],
  },
  {
    id: 'react-no-grid',
    corpus: 'react',
    split: 'development',
    query: 'How does CSS grid-template-columns calculate track sizes?',
    answerability: 'unanswerable',
    anchors: [],
  },
  {
    id: 'react-no-db',
    corpus: 'react',
    split: 'development',
    query:
      'How does PostgreSQL implement write-ahead logging and crash recovery?',
    answerability: 'unanswerable',
    anchors: [],
  },
  {
    id: 'react-no-gc',
    corpus: 'react',
    split: 'holdout',
    query:
      'How does the Java garbage collector move objects between generations?',
    answerability: 'unanswerable',
    anchors: [],
  },
  {
    id: 'react-no-router',
    corpus: 'react',
    split: 'holdout',
    query: 'How do React Router loaders revalidate nested routes?',
    answerability: 'unanswerable',
    anchors: [],
  },
  {
    id: 'py-queue',
    corpus: 'python',
    split: 'development',
    query: 'Which Python collection is recommended for efficient FIFO queues?',
    answerability: 'answerable',
    anchors: ['collections.deque'],
  },
  {
    id: 'py-stack',
    corpus: 'python',
    split: 'development',
    query:
      'How do you remove the last element from a Python list used as a stack?',
    answerability: 'answerable',
    anchors: ['~list.pop'],
  },
  {
    id: 'py-tuple',
    corpus: 'python',
    split: 'holdout',
    query: 'Can an immutable Python tuple contain mutable objects?',
    answerability: 'answerable',
    anchors: ['can contain mutable objects'],
  },
  {
    id: 'py-sorted',
    corpus: 'python',
    split: 'holdout',
    query: 'Does Python sorted change the original sequence?',
    answerability: 'answerable',
    anchors: ['returns a new sorted list while leaving the source unaltered'],
  },
  {
    id: 'py-set',
    corpus: 'python',
    split: 'holdout',
    query: 'Does a Python set contain duplicates?',
    answerability: 'answerable',
    anchors: ['an unordered collection with no duplicate elements'],
  },
  {
    id: 'py-no-hooks',
    corpus: 'python',
    split: 'development',
    query: 'How does React useState schedule a component render?',
    answerability: 'unanswerable',
    anchors: [],
  },
  {
    id: 'py-no-gc',
    corpus: 'python',
    split: 'development',
    query: 'How does Java garbage collection work with heap generations?',
    answerability: 'unanswerable',
    anchors: [],
  },
  {
    id: 'py-no-async',
    corpus: 'python',
    split: 'holdout',
    query: 'How does Python asyncio cancel a running task?',
    answerability: 'unanswerable',
    anchors: [],
  },
  {
    id: 'py-no-orm',
    corpus: 'python',
    split: 'holdout',
    query: 'How do Django ORM migrations modify database schemas?',
    answerability: 'unanswerable',
    anchors: [],
  },
];
/** 中文：使用本机服务及独占临时集合串行评测指定 Ollama 模型。 */
const main = async () => {
  const model = process.argv[2];
  if (!model) throw new Error('model_required');
  const qdrantUrl = new URL('http://127.0.0.1:6333');
  const ollamaUrl = new URL('http://127.0.0.1:11434');
  const collectionName = `ai-interviewer-memory-bench-universal-${randomUUID()}`;
  const before = await listCollectionNames(qdrantUrl);
  const files = [
    {
      key: 'cpp',
      path: resolve(
        '../docs/benchmarks/cpp-rag-candidate/C++面试知识库-含上下文.md'
      ),
      name: 'cpp.md',
      mime: 'text/markdown',
    },
    {
      key: 'react',
      path: '/tmp/rag-react-state.md',
      name: 'react.md',
      mime: 'text/markdown',
      expectedSha:
        'a3f22e0d7db0ba4337916c91615121d6ae2da813d64af792a958c7b26bf8c152',
    },
    {
      key: 'python',
      path: '/tmp/rag-python-data.txt',
      name: 'python.txt',
      mime: 'text/plain',
      expectedSha:
        '5f1a618b4c6ad93f5078ba43e95438e6968a1edad76c41c123fae5cdf9847620',
    },
  ];
  const corpus = [];
  for (const file of files) {
    const bytes = await readFile(file.path);
    const sha = createHash('sha256').update(bytes).digest('hex');
    if ('expectedSha' in file && sha !== file.expectedSha)
      throw new Error(`corpus_hash_mismatch:${file.key}`);
    const document = await extractDocument({
      name: file.name,
      mimeType: file.mime,
      bytes: new Uint8Array(bytes),
    });
    const kb = `bench-${file.key}-${randomUUID()}`;
    const chunks = createKnowledgeImportChunks({
      knowledgeBaseId: kb,
      document,
      maxChunkCharacters: 384,
    });
    corpus.push({
      ...file,
      sha,
      document,
      kb,
      chunks,
    });
  }
  for (const c of extra)
    for (const anchor of c.anchors)
      if (!corpus.find(x => x.key === c.corpus)?.document.text.includes(anchor))
        throw new Error(`anchor_missing:${c.id}`);
  const manifest = parseKnowledgeRetrievalManifest(
    JSON.parse(
      await readFile(
        '../docs/benchmarks/cpp-rag-candidate/cpp-retrieval-eval.v1.json',
        'utf8'
      )
    )
  );
  if (manifest.corpusSha256 !== corpus[0]?.sha)
    throw new Error('cpp_hash_mismatch');
  const cases: Case[] = [
    ...manifest.cases.map(c => ({ ...c, corpus: 'cpp' })),
    ...extra,
  ];
  const provider = createLocalEmbeddingProvider(
    ollamaUrl,
    model,
    createStageTimer({})
  );
  const events: Array<Record<string, unknown>> = [];
  const logger = {
    debug: (m: string, d?: Record<string, unknown>) => {
      if (m === 'memory.search.candidates' && d) events.push(d);
    },
    info: () => {},
    warn: () => {},
    error: () => {},
  };
  const store = createVectorStore(provider, collectionName, logger, {
    qdrantUrl: qdrantUrl.origin,
  });
  const observations: Observation[] = [];
  let benchmarkError: unknown;
  try {
    for (const doc of corpus) {
      const entries = doc.chunks.map(c => ({
        id: c.id,
        kind: 'note' as const,
        content: c.text,
        metadata: {
          createdAt: new Date().toISOString(),
          knowledgeBaseId: doc.kb,
          documentVersion: doc.document.id,
          ordinal: c.ordinal,
          source: doc.name,
        },
      }));
      const documents = createMemoryWriteDocuments(entries);
      for (let i = 0; i < documents.length; i += 32)
        await store.addDocuments(documents.slice(i, i + 32));
      process.stderr.write(
        `${model}: ${doc.key} ${documents.length} chunks indexed\n`
      );
    }
    for (const c of cases) {
      const doc = corpus.find(x => x.key === c.corpus);
      if (!doc) throw new Error('corpus_missing');
      const offset = events.length;
      const found = await store.similaritySearch(c.query, 5, {
        must: [{ key: 'metadata.knowledgeBaseId', match: { any: [doc.kb] } }],
      });
      const scores = events[offset]?.candidates;
      if (!Array.isArray(scores) || scores.length !== found.length)
        throw new Error(`score_missing:${c.id}`);
      if (
        scores.some(
          item =>
            typeof item?.score !== 'number' || !Number.isFinite(item.score)
        )
      )
        throw new Error(`score_invalid:${c.id}`);
      observations.push({
        id: c.id,
        corpus: c.corpus,
        split: c.split,
        answerability: c.answerability,
        query: c.query,
        anchors: c.anchors,
        candidates: found.map((d, i) => ({
          score: scores[i].score,
          anchorHits: c.anchors.map(a => d.pageContent.includes(a)),
        })),
      });
    }
    await writeFile(
      `/tmp/rag-universal-${model.replace(/[^a-z0-9]/gi, '-')}.json`,
      JSON.stringify(
        {
          model,
          corpus: corpus.map(c => ({
            key: c.key,
            sha: c.sha,
            chunks: c.chunks.length,
          })),
          observations,
        },
        null,
        2
      )
    );
  } catch (error) {
    benchmarkError = error;
  }
  let cleanupError: unknown;
  try {
    const res = await fetch(
      new URL(`/collections/${encodeURIComponent(collectionName)}`, qdrantUrl),
      { method: 'DELETE' }
    );
    if (!res.ok && res.status !== 404)
      throw new Error(`cleanup_failed:${res.status}`);
    const after = await listCollectionNames(qdrantUrl);
    if (JSON.stringify(before.sort()) !== JSON.stringify(after.sort()))
      throw new Error('collection_snapshot_changed');
  } catch (error) {
    cleanupError = error;
  }
  if (benchmarkError && cleanupError)
    throw new AggregateError(
      [benchmarkError, cleanupError],
      'benchmark_and_cleanup_failed'
    );
  if (benchmarkError) throw benchmarkError;
  if (cleanupError) throw cleanupError;
};
main().catch(e => {
  process.stderr.write(`${e instanceof Error ? e.stack : String(e)}\n`);
  process.exitCode = 1;
});
