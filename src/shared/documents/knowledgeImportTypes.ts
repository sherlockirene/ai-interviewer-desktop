// 中文：知识文档本机入库、确认与恢复所共享的可序列化契约。
import type { EmbeddingCapabilityRoute } from 'shared/embedding/capabilityRoute';
import type { KnowledgeDocumentContentKind } from './knowledgeDocumentStructureTypes';
import type { DocumentExtraction, DocumentExtractionMethod } from './types';

/** 中文：没有 ready 确认的导入不可进入检索；恢复态不会自动调用付费能力。 */
export type KnowledgeImportStatus =
  | 'awaiting_confirmation'
  | 'indexing'
  | 'paused'
  | 'ready'
  | 'failed'
  | 'cancelled'
  | 'interrupted';

/** 中文：一次文档版本使用的不可变 Embedding 与分块设置。 */
export interface KnowledgeImportEmbeddingSnapshot {
  /** 中文：精确来源、模型、地址与安全凭据引用；不包含密钥明文。 */
  route: EmbeddingCapabilityRoute;
  /** 中文：开始时确定的向量集合，重试不得按当前设置重新选择。 */
  collectionName: string;
  /** 中文：经能力解析确定的保守字符上限；未知模型也必须给出有界值。 */
  maxChunkCharacters: number;
}

/** 中文：仅保存可以从输入或执行层实际观测到的单文件统计。 */
export interface KnowledgeImportMetrics {
  /** 中文：原文件字节数。 */
  fileByteLength?: number;
  /** 中文：规范化文档包含的页数。 */
  pageCount?: number;
  /** 中文：至少有一个 OCR 文本块的页数。 */
  ocrPageCount?: number;
  /** 中文：规范化正文的 UTF-16 字符数，与预览计数保持一致。 */
  characterCount?: number;
  /** 中文：解析阶段累计墙钟耗时，单位为毫秒。 */
  parseDurationMs?: number;
  /** 中文：OCR 阶段累计墙钟耗时，单位为毫秒。 */
  ocrDurationMs?: number;
  /** 中文：实际生成并持久化的分块数。 */
  chunkCount?: number;
  /** 中文：结构感知分块耗时，单位为毫秒。 */
  chunkingDurationMs?: number;
  /** 中文：Embedding Provider 实际返回的使用量；未提供时保持缺失。 */
  embeddingUsage?: {
    /** 中文：Provider 实际报告的输入 Token 数。 */
    inputTokens?: number;
    /** 中文：Provider 实际报告的输入字符数。 */
    characters?: number;
    /** 中文：Provider 实际报告的请求数。 */
    requests?: number;
  };
  /** 中文：至少一块未返回用量或字段不一致，汇总只能代表部分已报告用量。 */
  embeddingUsageIncomplete?: boolean;
  /** 中文：所有成功分块的 Embedding 请求耗时，单位为毫秒。 */
  embeddingDurationMs?: number;
  /** 中文：Qdrant 集合初始化耗时，单位为毫秒。 */
  collectionInitializationDurationMs?: number;
  /** 中文：Qdrant 已确认写入耗时，单位为毫秒。 */
  qdrantWriteDurationMs?: number;
  /** 中文：Embedding 与 Qdrant 写入的总执行耗时，单位为毫秒。 */
  indexingDurationMs?: number;
}

/** 中文：持久化分块既记录原文来源，也记录实际向量确认进度。 */
export interface KnowledgeImportChunk {
  /** 中文：合法 UUID，同一文档版本重试时保持不变。 */
  id: string;
  /** 中文：从零开始的全文块序号。 */
  ordinal: number;
  /** 中文：按页和段落拆分后的正文，不静默截断。 */
  text: string;
  /** 中文：原始文件页号，从一开始。 */
  pageNumber: number;
  /** 中文：规范化文档中原始文本块身份。 */
  sourceBlockId: string;
  /** 中文：分块正文在来源页文字中的起始 UTF-16 偏移。 */
  sourceStart?: number;
  /** 中文：分块正文在来源页文字中的结束 UTF-16 偏移，不包含此处字符。 */
  sourceEnd?: number;
  /** 中文：文档格式可可靠提供的章节标题路径，未知结构为空数组。 */
  sectionPath?: string[];
  /** 中文：可检索内容的结构类别；旧存档可能没有该字段。 */
  contentKind?: KnowledgeDocumentContentKind;
  /** 中文：代码块围栏中的语言提示；未知或非代码内容不设置。 */
  codeLanguage?: string;
  /** 中文：取得该段文本的解析或 OCR 方法。 */
  method: DocumentExtractionMethod;
  /** 中文：只有 acknowledged 表示底层已经确认成功。 */
  status: 'pending' | 'writing' | 'acknowledged' | 'failed';
  /** 中文：用户显式启动后实际尝试写入的次数。 */
  attempts: number;
  /** 中文：底层确认写入的时间；未确认时缺失。 */
  acknowledgedAt?: number;
}

/** 中文：可关闭应用后恢复的文档版本与完整分块清单。 */
export interface KnowledgeImportJob {
  /** 中文：稳定导入任务身份，选择文件时分配。 */
  id: string;
  /** 中文：本次任务唯一允许写入的知识库。 */
  knowledgeBaseId: string;
  /** 中文：准备时的业务目标修订号，编辑或替换后失效。 */
  targetRevision: number;
  /** 中文：规范化文档内容版本，来自原始字节摘要。 */
  documentVersion: string;
  /** 中文：规范化正文、页序、完整性和警告的本机存档。 */
  document: DocumentExtraction;
  /** 中文：该版本唯一使用的 Embedding 路由及分块上限。 */
  embedding: KnowledgeImportEmbeddingSnapshot;
  /** 中文：本次文件解析和入库阶段的真实计时与用量摘要；旧存档可缺失。 */
  metrics?: KnowledgeImportMetrics;
  /** 中文：用户明确接受部分结果；不能通过省略字段隐式接受。 */
  acceptedPartial: boolean;
  /** 中文：完整持久化清单，确认进度不能只存在内存中。 */
  chunks: KnowledgeImportChunk[];
  /** 中文：任务的真实生命周期。 */
  status: KnowledgeImportStatus;
  /** 中文：删除向量前持久化的标记；清理未完成时禁止继续检索或重试入库。 */
  deletionPending?: boolean;
  /** 中文：SQLite 乐观锁修订号，初次创建为零。 */
  revision: number;
  /** 中文：任务创建时间。 */
  createdAt: number;
  /** 中文：最近一次持久化状态变化时间。 */
  updatedAt: number;
  /** 中文：有限失败原因，不保存 Provider 原始错误或正文。 */
  reason?:
    | 'indexing_failed'
    | 'embedding_failed'
    | 'vector_store_failed'
    | 'cancelled'
    | 'interrupted';
}

/** 中文：高频导入进度的最小事务载荷，不携带正文或完整分块清单。 */
export interface KnowledgeImportProgressUpdate {
  /** 中文：稳定的本地任务身份。 */
  id: string;
  /** 中文：写入前读取的 SQLite 乐观锁版本。 */
  expectedRevision: number;
  /** 中文：本次确认后的任务生命周期。 */
  status: KnowledgeImportStatus;
  /** 中文：本次进度落盘时间，使用毫秒时间戳。 */
  updatedAt: number;
  /** 中文：null 表示清除失败原因。 */
  reason: KnowledgeImportJob['reason'] | null;
  /** 中文：当前累计统计；缺省时保留已有统计。 */
  metrics?: KnowledgeImportMetrics;
  /** 中文：是否禁止该任务继续重试或检索。 */
  deletionPending: boolean;
  /** 中文：仅包含本次状态发生变化的分块。 */
  chunkUpdates: KnowledgeImportChunkProgressUpdate[];
}

/** 中文：单个分块的轻量状态补丁，正文仍留在 SQLite 原行中。 */
export interface KnowledgeImportChunkProgressUpdate {
  /** 中文：稳定的清单分块身份。 */
  id: string;
  /** 中文：该分块新的执行状态。 */
  status: KnowledgeImportChunk['status'];
  /** 中文：单调递增的显式尝试次数。 */
  attempts: number;
  /** 中文：只有底层向量写入已确认时才提供。 */
  acknowledgedAt?: number;
}

/** 中文：仅按已检索命中的文档版本和分块身份请求恢复原文。 */
export interface KnowledgeContextLookup {
  knowledgeBaseId: string;
  documentVersion: string;
  chunkId: string;
  matchedContent: string;
}

/** 中文：IO Facade 的最小存储能力，不拥有导入业务状态。 */
export interface KnowledgeImportStorage {
  /** 中文：可选的有界只读上下文恢复；无法核实时返回空。 */
  restoreContext?(input: KnowledgeContextLookup): Promise<string | null>;
  /** 中文：原子创建正文与清单；相同任务内容重复创建保持幂等。 */
  create(job: KnowledgeImportJob): Promise<KnowledgeImportJob>;
  /** 中文：按稳定任务身份读取存档。 */
  get(id: string): Promise<KnowledgeImportJob | null>;
  /** 中文：读取全部本机导入任务，不触发任何 Provider。 */
  list(): Promise<KnowledgeImportJob[]>;
  /** 中文：按读取时修订号原子保存，冲突不得覆盖更新的状态。 */
  save(
    job: KnowledgeImportJob,
    expectedRevision: number
  ): Promise<KnowledgeImportJob>;
  /**
   * 中文：以 CAS 事务更新头部状态及少量分块，不重写冻结正文和清单。
   * @param input 中文：只含变化状态的最小进度载荷。
   */
  updateProgress(
    input: KnowledgeImportProgressUpdate
  ): Promise<KnowledgeImportJob>;
  /** 中文：删除目标任务及从属清单；迟到写回不得重建。 */
  remove(id: string): Promise<void>;
}

/** 中文：正文预览准备输入；prepare 不发起 Embedding。 */
export interface PrepareKnowledgeImportInput {
  /** 中文：稳定任务身份。 */
  id: string;
  /** 中文：目标知识库身份。 */
  knowledgeBaseId: string;
  /** 中文：目标槽位当前修订号。 */
  targetRevision: number;
  /** 中文：公共解析/OCR 输出，不接受 File 或二进制文本解码。 */
  document: DocumentExtraction;
  /** 中文：准备时冻结的写入配置。 */
  embedding: KnowledgeImportEmbeddingSnapshot;
  /** 中文：解析和 OCR 实际耗时；分块与写入统计由 Application 补全。 */
  metrics?: Pick<KnowledgeImportMetrics, 'parseDurationMs' | 'ocrDurationMs'>;
  /** 中文：仅明确为 true 时允许不完整文档进入预览确认。 */
  acceptedPartial?: boolean;
}
