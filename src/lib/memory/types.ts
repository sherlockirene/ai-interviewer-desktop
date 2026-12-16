// 中文：长期记忆条目、向量元数据及检索结果的共享契约。
import type { KnowledgeDocumentContentKind } from 'shared/documents/knowledgeDocumentStructureTypes';

/** 中文：长期记忆支持的业务内容类别。 */
export type MemoryKind = 'question_answer' | 'summary' | 'note';

/** 中文：向量检索返回的轻量正文及可选来源元数据。 */
export type MemoryChunk = {
  /** 中文：向量记录的稳定逻辑身份。 */
  id: string;
  /** 中文：检索命中的正文内容。 */
  content: string;
  /** 中文：向量检索返回的原始相似度。 */
  score?: number;
  /** 中文：真实发送正文已从原文补充相邻上下文。 */
  contextExpanded?: boolean;
  /** 中文：可选来源和结构信息；旧向量记录可能缺少新增字段。 */
  metadata?: Partial<MemoryMetadata>;
};

/** 中文：记忆条目的来源、分类及文档结构追溯元数据。 */
export type MemoryMetadata = {
  /** 中文：写入记忆的时间。 */
  createdAt: string;
  /** 中文：用户可读的来源名称。 */
  source?: string;
  /** 中文：既有业务标签。 */
  tags?: string[];
  /** 中文：记忆所属知识库身份。 */
  knowledgeBaseId?: string;
  /** 中文：原始文件内容版本，区分同名文件的不同版本。 */
  documentVersion?: string;
  /** 中文：原始文件页号，从一开始。 */
  pageNumber?: number;
  /** 中文：原始解析块的稳定身份。 */
  sourceBlockId?: string;
  /** 中文：当前页原文范围起始 UTF-16 偏移。 */
  sourceStart?: number;
  /** 中文：当前页原文范围结束 UTF-16 偏移，不包含此处字符。 */
  sourceEnd?: number;
  /** 中文：获得该来源片段所用的解析或 OCR 方法。 */
  method?: string;
  /** 中文：文档内分块顺序，从零开始。 */
  ordinal?: number;
  /** 中文：可靠解析到的章节标题路径。 */
  sectionPath?: string[];
  /** 中文：分块正文的结构类型；未知结构保持缺省。 */
  contentKind?: KnowledgeDocumentContentKind;
  /** 中文：代码围栏声明的语言标记。 */
  codeLanguage?: string;
};

/** 中文：写入向量索引的标准化长期记忆记录。 */
export type MemoryEntry = {
  /** 中文：业务侧稳定身份。 */
  id: string;
  /** 中文：长期记忆业务类别。 */
  kind: MemoryKind;
  /** 中文：用于 Embedding 与检索的正文。 */
  content: string;
  /** 中文：写入及检索均保留的来源信息。 */
  metadata: MemoryMetadata;
};

/** 中文：批量写入向量 Provider 的记忆条目。 */
export type MemoryWriteRequest = {
  /** 中文：待写入的记忆条目列表。 */
  entries: MemoryEntry[];
};

/** 中文：创建单条长期记忆时的业务输入。 */
export type MemoryEntryInput = {
  /** 中文：长期记忆业务类别。 */
  kind: MemoryKind;
  /** 中文：用于 Embedding 与检索的正文。 */
  content: string;
  /** 中文：可选时间、来源、标签和文档结构信息。 */
  metadata?: Partial<MemoryMetadata>;
};

/** 中文：结构化问答记忆写入输入。 */
export type QuestionAnswerMemoryInput = {
  /** 中文：用户问题。 */
  question: string;
  /** 中文：问题答案。 */
  answer: string;
  /** 中文：可选答案摘要。 */
  summary?: string;
  /** 中文：可选来源追溯信息。 */
  metadata?: Partial<MemoryMetadata>;
};

/** 中文：向量检索命中项及相似度分数。 */
export type MemorySearchResult = {
  /** 中文：命中的记忆条目。 */
  entry: MemoryEntry;
  /** 中文：底层 Provider 返回的相似度分数。 */
  score: number;
};

/** 中文：长期记忆检索的可选范围。 */
export type MemorySearchOptions = {
  /** 中文：最多返回条目数。 */
  limit?: number;
  /** 中文：低于该分数的结果不纳入返回值。 */
  minScore?: number;
};
