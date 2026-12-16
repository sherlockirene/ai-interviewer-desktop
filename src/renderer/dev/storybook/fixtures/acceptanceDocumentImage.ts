// 中文：Full Application 文档 OCR 验收只使用内存中的最小有效图片。
const ACCEPTANCE_DOCUMENT_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAHUlEQVR4nGP4TyJgGNVABGAgRhEyGNVADKB9KAEAr639HzhpQWIAAAAASUVORK5CYII=';

/** 中文：Local OCR 内存桥对两份文件返回的固定正文，供验收核对正式草稿写入。 */
export const ACCEPTANCE_DOCUMENT_OCR_TEXT = 'Storybook 本地 OCR 示例文本';

/** 中文：创建可被正式图片解析器解码的 16×16 PNG 字节，不访问磁盘或网络。 */
export const createAcceptanceDocumentImage = () => {
  const binary = atob(ACCEPTANCE_DOCUMENT_PNG_BASE64);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
};
