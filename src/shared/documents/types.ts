// 中文：业务中立的文档输入、解析选项与可追溯结果契约。

/** 中文：首版接受的文件格式；旧 DOC 必须先转换。 */
export type DocumentFormat = 'txt' | 'md' | 'docx' | 'pdf' | 'png' | 'jpeg';

/** 中文：原始文件输入；字节由调用方读取，不包含业务目标状态。 */
export interface DocumentInput {
  /** 中文：原始文件名，用于扩展名校验和来源展示。 */
  name: string;
  /** 中文：选择器声明的 MIME；空值表示没有声明。 */
  mimeType?: string;
  /** 中文：原始文件字节；解析器不会转移或修改调用方缓冲区。 */
  bytes: Uint8Array;
}

/** 中文：解析参数；取消后的结果不可继续交给消费层。 */
export interface DocumentParseOptions {
  /** 中文：任务取消信号；隔离 Worker 仍须负责强制终止。 */
  signal?: AbortSignal;
  /** 中文：文本编码；GB18030 必须由用户显式选择。 */
  encoding?: 'utf-8' | 'gb18030';
  /** 中文：允许处理的 PDF 页数，只能收紧集中策略上限。 */
  maxPages?: number;
  /** 中文：基础设施注入的本地离线资源基址，不接受用户自定义远程地址。 */
  assetBaseUrl?: string;
}

/** 中文：文本的取得方式，方便后续 OCR 结果沿用同一契约。 */
export type DocumentExtractionMethod = 'text' | 'docx' | 'pdf' | 'ocr' | 'manual';

/** 中文：页面文字的相对位置，坐标及尺寸均相对页面宽高归一化。 */
export interface DocumentTextBoundingBox {
  /** 中文：距页面左边缘的相对横坐标。 */
  x: number;
  /** 中文：距页面上边缘的相对纵坐标。 */
  y: number;
  /** 中文：文字区域相对页面宽度。 */
  width: number;
  /** 中文：文字区域相对页面高度。 */
  height: number;
}

/** 中文：有序文本块，身份在同一内容版本和页序中稳定。 */
export interface DocumentTextBlock {
  /** 中文：文档摘要、页号与块序号构成的稳定身份。 */
  id: string;
  /** 中文：从 1 开始的来源页号。 */
  pageNumber: number;
  /** 中文：当前文本块的规范化正文。 */
  text: string;
  /** 中文：文本来自直接解析还是 OCR。 */
  method: DocumentExtractionMethod;
  /** 中文：页面内归一化坐标，缺失表示位置无法可靠确定。 */
  boundingBox?: DocumentTextBoundingBox;
}

/** 中文：有序页面；扫描页与空白页具有不同状态。 */
export interface DocumentPage {
  /** 中文：从 1 开始的文档页号；无物理页的文本/DOCX 使用逻辑页 1。 */
  pageNumber: number;
  /** 中文：按可读顺序连接本页文本块得到的正文。 */
  text: string;
  /** 中文：人工编辑后的内容格式；用于识别标题、列表和代码结构。 */
  contentFormat?: 'markdown' | 'plain';
  /** 中文：需要 OCR 的页含可见内容；空白页无需 OCR。 */
  status: 'text' | 'needs_ocr' | 'blank';
  /** 中文：本页原始取得方式，未识字的图片仍标记为 OCR。 */
  method: DocumentExtractionMethod;
  /** 中文：按页内可读顺序排列的文本块。 */
  blocks: DocumentTextBlock[];
}

/** 中文：可显示的原始文件来源，不携带全文或凭据。 */
export interface DocumentSource {
  /** 中文：原始文件名。 */
  name: string;
  /** 中文：已规范化的 MIME 声明，未声明时为空字符串。 */
  mimeType: string;
  /** 中文：经过扩展名、MIME 和实际内容交叉校验的格式。 */
  format: DocumentFormat;
  /** 中文：原始字节长度。 */
  byteLength: number;
}

/** 中文：解析警告只保存有限原因码，不透传库的原文日志。 */
export interface DocumentWarning {
  /** 中文：供翻译层映射的警告原因。 */
  reason: 'document_layout_approximate';
  /** 中文：关联页号；没有页号表示整份文档。 */
  pageNumber?: number;
}

/** 中文：三个业务入口消费的同一份规范化结果。 */
export interface DocumentExtraction {
  /** 中文：原始内容 SHA-256；重命名不会改变身份。 */
  id: string;
  /** 中文：用户编辑后正文的内容版本；原文件摘要仍保存在 id 中。 */
  contentRevision?: string;
  /** 中文：有序页正文以空行连接的全文。 */
  text: string;
  /** 中文：完整页序，包含扫描页和空白页。 */
  pages: DocumentPage[];
  /** 中文：原始文件来源。 */
  source: DocumentSource;
  /** 中文：不能随着全文连接而丢弃的警告。 */
  warnings: DocumentWarning[];
  /** 中文：存在扫描页时不能标记为完整可提交结果。 */
  completeness: 'complete' | 'needs_ocr' | 'partial';
}
