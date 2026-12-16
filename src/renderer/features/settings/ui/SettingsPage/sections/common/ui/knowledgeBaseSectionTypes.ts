// 中文：知识库设置卡片与导入面板共用的展示契约。
import type { KnowledgeImportStatus } from 'shared/documents/knowledgeImportTypes';

/** 中文：设置页中一个已保存知识库的展示快照。 */
export type KnowledgeBaseListItem = {
  /** 中文：知识库稳定身份。 */
  id: string;
  /** 中文：用户可编辑的知识库名称。 */
  name: string;
  /** 中文：资料创建时间，历史记录缺失时不伪造日期。 */
  createdAt?: number;
  /** 中文：可选的知识库说明。 */
  description?: string;
  /** 中文：迁移文件对应的原库和文档版本，用于显示真实统计。 */
  searchScope?: import('lib/memory/knowledgeSourceScope').KnowledgeSourceScope;
  /** 中文：区分内置面试库与导入文件来源。 */
  sourceLabel: string;
  /** 中文：该库当前是否参与检索。 */
  searchEnabled: boolean;
  /** 中文：删除未完成时只允许重试删除，不允许搜索。 */
  deletionPending?: boolean;
  /** 中文：可选的持久化入库状态。 */
  indexingStatus?: KnowledgeImportStatus;
  /** 中文：标记不可删除或不可改名的默认库。 */
  isDefault: boolean;
  /** 中文：该资料使用的服务商和模型精确匹配当前 Embedding 选择。 */
  isCurrentEmbedding?: boolean;
  /** 中文：创建该库时使用的向量模型展示名。 */
  embeddingModelLabel?: string;
  /** 中文：当前库与活动 Embedding 路由不兼容时禁用操作。 */
  isMismatched?: boolean;
  /** 中文：不兼容时用于说明原 Provider 的可选名称。 */
  mismatchProviderLabel?: string;
  /** 中文：只有精确匹配当前冻结 Embedding 路由的就绪库允许追加。 */
  canAppend?: boolean;
};

/** 中文：可用知识库中单份已完成文档的真实统计文案。 */
export type KnowledgeBaseDocumentStatsText = {
  /** 中文：处理耗时分组标题。 */
  processingHeading: string;
  /** 中文：页数格式化函数。 */
  pages: (count: number) => string;
  /** 中文：文件大小格式化函数。 */
  fileSize: (size: string) => string;
  /** 中文：使用 OCR 的页数格式化函数。 */
  ocrPages: (count: number) => string;
  /** 中文：正文解析耗时格式化函数。 */
  parse: (durationMs: number) => string;
  /** 中文：OCR 耗时格式化函数。 */
  ocr: (durationMs: number) => string;
  /** 中文：结构分块耗时格式化函数。 */
  chunking: (durationMs: number) => string;
  /** 中文：向量生成耗时格式化函数。 */
  embedding: (durationMs: number) => string;
  /** 中文：集合初始化耗时格式化函数。 */
  collectionInitialization: (durationMs: number) => string;
  /** 中文：Qdrant 写入耗时格式化函数。 */
  qdrant: (durationMs: number) => string;
  /** 中文：完整入库耗时格式化函数。 */
  indexing: (durationMs: number) => string;
  /** 中文：Provider 返回的用量格式化函数。 */
  embeddingUsage: (summary: string) => string;
  /** 中文：Provider 未返回用量时的说明。 */
  embeddingUsageUnavailable: string;
  /** 中文：旧记录缺少耗时数据时的说明。 */
  historyUnavailable: string;
};

/** 中文：知识库列表、管理卡片和批量导入的静态展示文案。 */
export type SettingsKnowledgeBaseText = {
  /** 中文：整个知识库设置区的标题。 */
  heading: string;
  /** 中文：整个知识库设置区的说明。 */
  description: string;
  /** 中文：可用知识库卡片区域标题。 */
  listHeading: string;
  /** 中文：可用知识库卡片区域说明。 */
  listHelper: string;
  /** 中文：知识库名称字段标签。 */
  nameLabel: string;
  /** 中文：来源信息标签。 */
  sourceLabel: string;
  /** 中文：是否参与检索的标签。 */
  searchLabel: string;
  /** 中文：按库删除动作标签。 */
  deleteLabel: string;
  /** 中文：导入区域标题。 */
  importHeading: string;
  /** 中文：导入区域说明。 */
  importHelper: string;
  /** 中文：新建知识库名称字段标签。 */
  importNameLabel: string;
  /** 中文：新建知识库名称输入占位文案。 */
  importNamePlaceholder: string;
  /** 中文：旧版导入按钮文案，保留兼容展示契约。 */
  importButtonLabel: string;
  /** 中文：一次性开始导入所选文件批次的按钮文案。 */
  startImportLabel: string;
  /** 中文：Embedding 模型元数据标签。 */
  embeddingColumn: string;
  /** 中文：旧版知识库模型信息缺失时的文案。 */
  legacyLabel: string;
  /** 中文：知识库与当前模型不兼容时的悬浮提示模板。 */
  mismatchTooltip: string;
  /** 中文：汇总单库中文档数、字符数与分块数。 */
  documentsSummary: (
    /** 中文：已完成入库的文档数量。 */
    count: number,
    /** 中文：文档正文字符总量。 */
    characters: number,
    /** 中文：文档向量分块总量。 */
    chunks: number
  ) => string;
  /** 中文：展开单库文档明细的按钮文案。 */
  expandDocuments: string;
  /** 中文：收起单库文档明细的按钮文案。 */
  collapseDocuments: string;
  /** 中文：可用知识库中文档统计字段文案。 */
  documentStats: KnowledgeBaseDocumentStatsText;
};
