// 中文：集中声明文档导入上限，所有业务入口沿用同一策略。

/** 中文：解析、OCR 与隔离任务使用的初始有界策略。 */
export const DOCUMENT_IMPORT_POLICY = {
  /** 中文：原始单文件最大字节数，25 MiB。 */
  maxFileBytes: 25 * 1024 * 1024,
  /** 中文：PDF 最多处理 100 页，禁止静默截断。 */
  maxPages: 100,
  /** 中文：OCR 位图最长边的像素上限。 */
  maxImageEdge: 3072,
  /** 中文：单张 OCR 位图的总像素上限。 */
  maxImagePixels: 8_000_000,
  /** 中文：单页 OCR 的执行超时。 */
  ocrPageTimeoutMs: 60_000,
  /** 中文：整份文档任务的执行超时。 */
  taskTimeoutMs: 10 * 60_000,
} as const;
