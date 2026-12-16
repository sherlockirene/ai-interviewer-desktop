// 中文：正式验收知识导入只使用当前场景独立的内存存档。
import type {
  KnowledgeImportJob,
  KnowledgeImportProgressUpdate,
  KnowledgeImportStorage,
} from 'shared/documents/knowledgeImportTypes';
import type { DocumentExtraction } from 'shared/documents/types';
import type { FullApplicationAcceptanceScenario } from '../fullApplicationAcceptanceScenarios';

const ACCEPTANCE_KNOWLEDGE_IMPORT_TIME = Date.UTC(2026, 9, 10, 11, 55, 0);
const ACCEPTANCE_KNOWLEDGE_IMPORT_EMBEDDING = {
  route: {
    domain: 'embedding',
    providerId: 'aliyun',
    source: 'byok',
    model: 'text-embedding-v3',
    secretsProfileId: 'default',
    credentialId: 'storybook-dashscope',
    selectionKey: 'embedding:aliyun:byok:text-embedding-v3',
    fallbackReason: null,
    baseUrl: 'https://dashscope.aliyuncs.com/api/v1',
  },
  collectionName: 'ai-interviewer-memory-aliyun-text-embedding-v3',
  maxChunkCharacters: 384,
} as const satisfies KnowledgeImportJob['embedding'];

type AcceptanceKnowledgeImportChunkSeed = {
  /** 中文：当前故事的分块稳定 UUID。 */
  id: string;
  /** 中文：可用于展示与验证的合成正文。 */
  text: string;
  /** 中文：恢复时展示的确认或失败进度。 */
  status: 'pending' | 'acknowledged' | 'failed';
  /** 中文：仅表示已发生的故事内存尝试次数，不会真的发起请求。 */
  attempts: number;
  /** 中文：已确认的内存块固定确认时间。 */
  acknowledgedAt?: number;
};

/** 中文：只生成纯文本的故事正文和页序，不调用任何解析器或模型。 */
const createAcceptanceDocument = (
  /** 中文：稳定且合成的文档版本摘要。 */
  id: string,
  /** 中文：正式页面展示的合成文件名。 */
  fileName: string,
  /** 中文：按页内顺序的短文本块。 */
  paragraphs: readonly string[]
): DocumentExtraction => {
  const text = paragraphs.join('\n\n');
  const blocks = paragraphs.map((paragraph, index) => ({
    id: `${id}:block:${index}`,
    pageNumber: 1,
    text: paragraph,
    method: 'text' as const,
  }));

  return {
    id,
    text,
    pages: [
      {
        pageNumber: 1,
        text,
        status: 'text',
        method: 'text',
        blocks,
      },
    ],
    source: {
      name: fileName,
      mimeType: 'text/plain',
      format: 'txt',
      byteLength: new TextEncoder().encode(text).length,
    },
    warnings: [],
    completeness: 'complete',
  };
};

/** 中文：构造完全冻结、仅可供 Runtime.restore 展示的单个合成存档。 */
const createAcceptanceKnowledgeImportSeed = (input: {
  /** 中文：故事中稳定的导入任务身份。 */
  id: string;
  /** 中文：配对 Settings 元数据的稳定知识库身份。 */
  knowledgeBaseId: string;
  /** 中文：正式设置页显示的合成文件名。 */
  fileName: string;
  /** 中文：合成解析结果的版本摘要。 */
  documentId: string;
  /** 中文：合成页面中按序排列的小文本块。 */
  paragraphs: readonly string[];
  /** 中文：展示存档的真实 lifecycle 状态。 */
  status: 'awaiting_confirmation' | 'paused' | 'failed' | 'ready';
  /** 中文：完整持久化清单中的块确认状态。 */
  chunks: readonly AcceptanceKnowledgeImportChunkSeed[];
  /** 中文：失败状态仅使用稳定错误原因码。 */
  reason?: 'indexing_failed';
}): KnowledgeImportJob => {
  const document = createAcceptanceDocument(
    input.documentId,
    input.fileName,
    input.paragraphs
  );
  return {
    id: input.id,
    knowledgeBaseId: input.knowledgeBaseId,
    targetRevision: 0,
    documentVersion: document.id,
    document,
    embedding: structuredClone(ACCEPTANCE_KNOWLEDGE_IMPORT_EMBEDDING),
    acceptedPartial: false,
    chunks: input.chunks.map((chunk, ordinal) => ({
      id: chunk.id,
      ordinal,
      text: chunk.text,
      pageNumber: 1,
      sourceBlockId:
        document.pages[0]?.blocks[ordinal]?.id ??
        `${document.id}:block:${ordinal}`,
      method: 'text' as const,
      status: chunk.status,
      attempts: chunk.attempts,
      ...(chunk.acknowledgedAt === undefined
        ? {}
        : { acknowledgedAt: chunk.acknowledgedAt }),
    })),
    status: input.status,
    revision: 0,
    createdAt: ACCEPTANCE_KNOWLEDGE_IMPORT_TIME,
    updatedAt: ACCEPTANCE_KNOWLEDGE_IMPORT_TIME,
    ...(input.reason === undefined ? {} : { reason: input.reason }),
  };
};

/** 中文：根据有限故事身份提供合成存档，其余场景只得到空的独立内存存储。 */
const createAcceptanceKnowledgeImportSeeds = (
  /** 中文：当前工具栏选择的隔离故事身份。 */
  scenario: FullApplicationAcceptanceScenario
): KnowledgeImportJob[] => {
  if (scenario === 'knowledge-source-ready') {
    const job = createAcceptanceKnowledgeImportSeed({
      id: '2056c87b-1845-44cb-98f5-24a56d21c98f',
      knowledgeBaseId: 'story-ready',
      fileName: 'C++设计模式.md',
      documentId:
        '5f146d5c1b94d9148940709849eb79b5ee2f5f8a9501399baa37c3f279610abc',
      paragraphs: ['面向接口设计有助于控制模块依赖。'],
      status: 'ready',
      chunks: [
        {
          id: 'b7a29312-1cc8-461d-bc95-1a5809d7ce4c',
          text: '面向接口设计有助于控制模块依赖。',
          status: 'acknowledged',
          attempts: 1,
          acknowledgedAt: ACCEPTANCE_KNOWLEDGE_IMPORT_TIME,
        },
      ],
    });
    job.metrics = {
      pageCount: 1,
      ocrPageCount: 0,
      characterCount: job.document.text.length,
      chunkCount: 1,
      parseDurationMs: 40,
      chunkingDurationMs: 2,
      embeddingDurationMs: 460,
      qdrantWriteDurationMs: 32,
      indexingDurationMs: 500,
    };
    return [job];
  }
  if (scenario === 'knowledge-import-awaiting-confirmation') {
    return [
      createAcceptanceKnowledgeImportSeed({
        id: 'b8a3b630-68e1-4ccb-9a53-e6fd200a5101',
        knowledgeBaseId: 'f8cae670-e460-4b47-9de7-ef796bc692af',
        fileName: 'storybook-import-awaiting-confirmation.txt',
        documentId:
          'a2ef6477e50ac66ef3151d5b55521d9b76c389d6e0ce4fbe0a4f37d8f2d8f45c',
        paragraphs: ['验收专用的合成缓存说明。'],
        status: 'awaiting_confirmation',
        chunks: [
          {
            id: '72e54416-e571-4d89-9b19-96f5ac623fbc',
            text: '验收专用的合成缓存说明。',
            status: 'pending',
            attempts: 0,
          },
        ],
      }),
    ];
  }
  if (scenario === 'knowledge-import-failed-partial') {
    return [
      createAcceptanceKnowledgeImportSeed({
        id: 'a7d9e42a-2c61-48ba-88c1-bc8365b57ff0',
        knowledgeBaseId: 'a14847ad-6b0a-4dc4-b953-86efea32cf98',
        fileName: 'storybook-import-failed-partial.txt',
        documentId:
          'c76a29a882cda179fb983a447c5c4163c31087d591d084eeaca33591c42a083c',
        paragraphs: [
          '第一段已经由内存向量服务确认。',
          '第二段失败，等待用户显式重试。',
        ],
        status: 'failed',
        reason: 'indexing_failed',
        chunks: [
          {
            id: '8e7607b0-21d5-41bf-a023-253f45b25466',
            text: '第一段已经由内存向量服务确认。',
            status: 'acknowledged',
            attempts: 1,
            acknowledgedAt: ACCEPTANCE_KNOWLEDGE_IMPORT_TIME,
          },
          {
            id: '45c60a8a-5312-4b63-a5b7-ef83a23f6150',
            text: '第二段失败，等待用户显式重试。',
            status: 'failed',
            attempts: 1,
          },
        ],
      }),
    ];
  }
  if (scenario === 'knowledge-import-paused') {
    return [
      createAcceptanceKnowledgeImportSeed({
        id: '1548a357-bb91-4f92-81a6-9fb2c42c44b8',
        knowledgeBaseId: '49fa7b22-e80b-43e2-ae36-541aac0d8681',
        fileName: 'storybook-import-paused.txt',
        documentId:
          'd723c8a662b2f08967520455a7dbe26f1546bfe95aeff8d2f46e8f49f8c27da2',
        paragraphs: [
          '第一段已由内存向量服务确认。',
          '第二段尚未写入，恢复后从此分块继续。',
        ],
        status: 'paused',
        chunks: [
          {
            id: '8965242f-c5ca-4199-a603-04786ca1ecc6',
            text: '第一段已由内存向量服务确认。',
            status: 'acknowledged',
            attempts: 1,
            acknowledgedAt: ACCEPTANCE_KNOWLEDGE_IMPORT_TIME,
          },
          {
            id: '8e10949d-9df1-40bf-86f4-fdb7286a1fd2',
            text: '第二段尚未写入，恢复后从此分块继续。',
            status: 'pending',
            attempts: 0,
          },
        ],
      }),
    ];
  }
  return [];
};

/** 中文：冻结正文、目标、路由与块身份，进度写入不能替换导入版本。 */
const frozenSignature = (
  /** 中文：比较原存档与待写入任务的不可变内容。 */
  job: KnowledgeImportJob
): string =>
  JSON.stringify([
    job.knowledgeBaseId,
    job.targetRevision,
    job.documentVersion,
    job.document,
    job.embedding,
    job.acceptedPartial,
    job.chunks.map(chunk => [
      chunk.id,
      chunk.ordinal,
      chunk.text,
      chunk.pageNumber,
      chunk.sourceBlockId,
      chunk.method,
    ]),
  ]);

/** 中文：没有全部分块确认的任务不得被存为可检索状态。 */
const assertReadyConfirmed = (
  /** 中文：需要跨存档边界校验的完整任务快照。 */
  job: KnowledgeImportJob
): void => {
  if (
    job.status === 'ready' &&
    job.chunks.some(chunk => chunk.status !== 'acknowledged')
  ) {
    throw new Error('knowledge_import_unconfirmed');
  }
};

/** 中文：验收每次安装都创建空存储，不继承宿主或上一个场景的数据。 */
export const createAcceptanceKnowledgeImportStorage = (
  /** 中文：每个故事显式提供的初始导入存档场景。 */
  scenario: FullApplicationAcceptanceScenario = 'normal'
): KnowledgeImportStorage => {
  const jobs = new Map<string, KnowledgeImportJob>(
    createAcceptanceKnowledgeImportSeeds(scenario).map(
      job => [job.id, structuredClone(job)] as const
    )
  );

  return {
    create: async (
      /** 中文：只创建已准备好正文与完整分块清单的存档。 */
      job: KnowledgeImportJob
    ) => {
      assertReadyConfirmed(job);
      const existing = jobs.get(job.id);
      if (existing) {
        if (frozenSignature(existing) !== frozenSignature(job)) {
          throw new Error('knowledge_import_conflict');
        }
        return structuredClone(existing);
      }
      const created = structuredClone({ ...job, revision: 0 });
      jobs.set(created.id, created);
      return structuredClone(created);
    },
    get: async (
      /** 中文：待读取的稳定任务身份。 */
      id: string
    ) => {
      const job = jobs.get(id);
      return job ? structuredClone(job) : null;
    },
    list: async () =>
      [...jobs.values()]
        .sort(
          (left, right) =>
            left.createdAt - right.createdAt || left.id.localeCompare(right.id)
        )
        .map(job => structuredClone(job)),
    save: async (
      /** 中文：保存完整生命周期快照，保留原正文与路由身份。 */
      job: KnowledgeImportJob,
      /** 中文：读档时取得的修订号，作为原子比较交换条件。 */
      expectedRevision: number
    ) => {
      const existing = jobs.get(job.id);
      if (
        !existing ||
        existing.revision !== expectedRevision ||
        frozenSignature(existing) !== frozenSignature(job)
      ) {
        throw new Error('knowledge_import_conflict');
      }
      assertReadyConfirmed(job);
      for (let index = 0; index < existing.chunks.length; index += 1) {
        if (
          existing.chunks[index]?.status === 'acknowledged' &&
          job.chunks[index]?.status !== 'acknowledged'
        ) {
          throw new Error('knowledge_import_ack_regression');
        }
      }
      const saved = structuredClone({
        ...job,
        createdAt: existing.createdAt,
        revision: expectedRevision + 1,
      });
      jobs.set(saved.id, saved);
      return structuredClone(saved);
    },
    updateProgress: async (
      /** 中文：轻量进度补丁，不携带冻结正文和完整分块清单。 */
      input: KnowledgeImportProgressUpdate
    ) => {
      const existing = jobs.get(input.id);
      if (!existing || existing.revision !== input.expectedRevision) {
        throw new Error('knowledge_import_conflict');
      }
      const updates = new Map(
        input.chunkUpdates.map(chunk => [chunk.id, chunk])
      );
      const next = structuredClone({
        ...existing,
        revision: input.expectedRevision + 1,
        status: input.status,
        updatedAt: input.updatedAt,
        ...(input.reason === null
          ? { reason: undefined }
          : { reason: input.reason }),
        ...(input.metrics === undefined ? {} : { metrics: input.metrics }),
        ...(input.deletionPending
          ? { deletionPending: true }
          : { deletionPending: undefined }),
        chunks: existing.chunks.map(chunk => {
          const update = updates.get(chunk.id);
          return update ? { ...chunk, ...update } : chunk;
        }),
      });
      assertReadyConfirmed(next);
      for (const [id, update] of updates) {
        const previous = existing.chunks.find(chunk => chunk.id === id);
        if (
          previous?.status === 'acknowledged' &&
          update.status !== 'acknowledged'
        ) {
          throw new Error('knowledge_import_ack_regression');
        }
      }
      jobs.set(input.id, next);
      return structuredClone(next);
    },
    remove: async (
      /** 中文：删除任务及清单；后续保存无法通过 CAS 重新创建。 */
      id: string
    ) => {
      jobs.delete(id);
    },
  };
};
