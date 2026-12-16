// 共享 OCR Provider 稳定标识，主进程和 Preload 必须使用同一份定义。

/** 中文：内置 OCR Provider 的稳定标识集合，不能在进程注册表中重复手写。 */
export const OCR_PROVIDER_IDS = {
  /** 中文：运行在主进程中的本地 Tesseract OCR。 */
  localTesseract: 'local-tesseract',
} as const;

/** 中文：当前内置 OCR Provider 标识的联合类型。 */
export type OcrBuiltinProviderId =
  (typeof OCR_PROVIDER_IDS)[keyof typeof OCR_PROVIDER_IDS];
