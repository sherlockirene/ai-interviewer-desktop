// 中文：知识文档导入的应用展示契约，设置页只消费状态和动作。
import type { DocumentImportViewState } from 'shared/documents/documentImportViewTypes';
import type { KnowledgeImportJob } from 'shared/documents/knowledgeImportTypes';

/** 中文：显式确认前展示的正文与冻结模型说明。 */
export interface KnowledgeDocumentPreview {
  /** 中文：用户输入的知识库名称。 */ name: string;
  /** 中文：当前预览的文档内容摘要，用于匹配文件任务。 */ documentId?: string;
  /** 中文：可折叠预览的规范化正文。 */ text: string;
  /** 中文：按原始页面保留正文与编辑格式，避免编辑时破坏其他页的来源。 */
  pages?: Array<{
    /** 中文：文档中的原始页号。 */ pageNumber: number;
    /** 中文：本页当前正文。 */ text: string;
    /** 中文：正文按 Markdown 或普通文本解释。 */ contentFormat: 'markdown' | 'plain';
  }>;
  /** 中文：确认时使用的 Embedding 来源。 */ source: string;
  /** 中文：确认时使用的 Embedding 模型。 */ model: string;
  /** 中文：当前正文的字符数量。 */ characters: number;
  /** 中文：需要核对正文的混合页号，可由存档恢复。 */ layoutWarningPages?: number[];
}

/** 中文：单个文件从解析到入库完成的一张待处理卡片。 */
export interface KnowledgeImportQueueItem {
  /** 中文：文件任务身份，队列期间稳定。 */ id: string;
  /** 中文：导入文件名。 */ fileName: string;
  /** 中文：本文件绑定的目标知识库身份。 */ knowledgeBaseId: string;
  /** 中文：卡片展示的目标知识库名称。 */ knowledgeBaseName: string;
  /** 中文：不含文档正文的解析/OCR 状态。 */ fileImport: DocumentImportViewState;
  /** 中文：显式确认前可折叠查看的正文摘要。 */ preview?: KnowledgeDocumentPreview;
  /** 中文：正在生成冻结的分块清单。 */ preparingPreview?: boolean;
  /** 中文：本文件持久化的索引任务；所有阶段共用此卡。 */
  job?: KnowledgeImportJob;
}

/** 中文：页面只读取运行时发布的快照，不读取存储或 Provider。 */
export interface KnowledgeDocumentImportViewState {
  /** 中文：不含正文的共用文件解析/OCR 展示状态。 */ fileImport: DocumentImportViewState;
  /** 中文：等待用户明确确认的正文预览。 */ preview?: KnowledgeDocumentPreview;
  /** 中文：只在构建新文档清单时阻止旧预览确认。 */ preparingPreview?: boolean;
  /** 中文：真实持久化索引任务及分块确认进度。 */ jobs: KnowledgeImportJob[];
  /** 中文：逐文件待处理卡片；成功任务退出队列并保留在 jobs 中供统计汇总。 */
  items?: KnowledgeImportQueueItem[];
}

/** 中文：Application 单例注入的最小运行时能力。 */
export interface KnowledgeDocumentImportRuntime {
  /** 中文：读取稳定展示快照。 */ getState(): KnowledgeDocumentImportViewState;
  /** 中文：订阅状态变化并返回取消订阅函数。 */ subscribe(
    listener: () => void
  ): () => void;
  /** 中文：单文件兼容入口；新建时为该文件创建一个库，追加时使用指定库。 */ begin(input: {
    name: string;
    file: File;
    /** 中文：指定已有库时追加文档；缺省时为该文件新建一个库。 */
    targetKnowledgeBaseId?: string;
  }): void | Promise<void>;
  /** 中文：同一批文件共用一个新库或一个已有库目标。 */ beginBatch(input: {
    /** 中文：新建库时使用的名称；追加到已有库时忽略。 */
    name: string;
    /** 中文：由同一次文件选择或拖放收集的文档清单。 */
    files: File[];
    /** 中文：可选的已有库目标；缺省时整批只创建一个新库。 */
    targetKnowledgeBaseId?: string;
  }): void | Promise<void>;
  /** 中文：用户确认来源后继续对应文件的 OCR。 */ continueOcr(
    itemId?: string
  ): void | Promise<void>;
  /** 中文：请求暂停对应文件的解析或 OCR 任务。 */ pauseFile(
    itemId?: string
  ): void;
  /** 中文：恢复对应文件的暂停任务。 */ resumeFile(
    itemId?: string
  ): void | Promise<void>;
  /** 中文：用户显式选择页范围后请求指定文件重新识别。 */ requestOcrPages(
    pageRange: string,
    itemId?: string
  ): void | Promise<void>;
  /** 中文：显式重试指定文件，可重新选择文本编码。 */ retryFile(
    encoding?: 'utf-8' | 'gb18030',
    itemId?: string
  ): void | Promise<void>;
  /** 中文：显式接受指定文件的部分页解析结果。 */ acceptPartial(
    itemId?: string
  ): void | Promise<void>;
  /** 中文：取消指定文件的解析或 OCR。 */ cancelFile(itemId?: string): void;
  /** 中文：移除指定的未确认文件导入，不删除已有知识库。 */ removeFile(
    itemId?: string
  ): void | Promise<void>;
  /** 中文：明确确认指定文件的预览后才开始 Embedding。 */ confirm(
    itemId?: string
  ): void | Promise<void>;
  /** 中文：保存指定页的编辑正文并重建待确认分块。 */
  editPage?: (pageNumber: number, text: string, itemId?: string, format?: 'markdown' | 'plain') => boolean | Promise<boolean>;
  /** 中文：仅打开待确认任务正文预览，不发起 Embedding。 */ openPreview(
    jobId: string
  ): void | Promise<void>;
  /** 中文：重试指定任务未确认的块。 */ retryJob(
    jobId: string
  ): void | Promise<void>;
  /** 中文：请求在已确认分块边界暂停索引。 */ pauseJob(
    jobId: string
  ): void | Promise<void>;
  /** 中文：继续已暂停并持久化的索引任务。 */ resumeJob(
    jobId: string
  ): void | Promise<void>;
  /** 中文：取消指定索引任务。 */ cancelJob(
    jobId: string
  ): void | Promise<void>;
  /** 中文：删除知识库并清理对应文档任务。 */ removeKnowledgeBase(
    id: string
  ): void | Promise<void>;
  /** 中文：只恢复存档，不自动调用 Provider。 */ restore(): void | Promise<void>;
}

/** 中文：设置 UI 订阅得到的快照与显式动作，不暴露运行时管理接口。 */
export interface KnowledgeDocumentImportControl
  extends Omit<
    KnowledgeDocumentImportRuntime,
    'getState' | 'subscribe' | 'restore'
  > {
  /** 中文：当前文档解析、预览与索引任务快照。 */
  state: KnowledgeDocumentImportViewState;
}
