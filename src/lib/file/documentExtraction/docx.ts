// 中文：通过 Mammoth 读取 DOCX 正文和表格，不读取嵌入图片文字。
import mammoth from 'mammoth';
import { normalizeDocumentText } from './text';

/**
 * 中文：从真实 ZIP 文档提取原始段落文本，兼容 Node 与浏览器入口。
 * @param bytes 经过格式校验的原始 DOCX 字节。
 */
export const extractDocxText = async (bytes: Uint8Array): Promise<string> => {
  const copy = new Uint8Array(bytes);
  const input =
    typeof Buffer === 'undefined'
      ? { arrayBuffer: copy.buffer }
      : { buffer: Buffer.from(copy) };
  const result = await mammoth.extractRawText(input);
  return normalizeDocumentText(result.value);
};
