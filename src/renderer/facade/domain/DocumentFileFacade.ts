// 中文：文档文件读取的最小 IO 边界，不选择格式或改变导入任务状态。
import type { DocumentInput } from 'shared/documents/types';
/** 中文：浏览器文件 IO，业务限制在 Application 校验。 */
export const readDocumentFile = async (
  /** 中文：用户选中的文件句柄，读取后仅将字节送给解析器。 */ file: {
    name: string;
    type: string;
    arrayBuffer(): Promise<ArrayBuffer>;
  }
): Promise<DocumentInput> => ({
  name: file.name,
  mimeType: file.type,
  bytes: new Uint8Array(await file.arrayBuffer()),
});
