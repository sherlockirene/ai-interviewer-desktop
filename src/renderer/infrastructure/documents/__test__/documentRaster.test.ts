// 中文：文档图像归一化的 IO 边界测试，检查尺寸限制与资源释放。
import { describe, expect, it, vi } from 'vitest';
import * as client from '../documentParserClient';
const normalize = async (dimensions: { width: number; height: number }, fail = false) => {
  const close = vi.fn();
  const drawImage = vi.fn();
  const convertToBlob = fail ? vi.fn().mockRejectedValue(new Error('bad image')) : vi.fn().mockResolvedValue(new Blob([new Uint8Array([1, 2])], { type: 'image/png' }));
  const canvas = vi.fn().mockImplementation(() => ({ getContext: () => ({ drawImage }), convertToBlob }));
  const decode = vi.fn().mockResolvedValue({ ...dimensions, close });
  const implementation = (client as unknown as { normalizeDocumentImage?: (bytes: Uint8Array, mimeType: string, dependencies: unknown) => Promise<unknown> }).normalizeDocumentImage;
  expect(implementation).toBeTypeOf('function');
  const result = implementation!(new Uint8Array([1]), 'image/jpeg', { decode, canvas });
  return { result, close, drawImage, canvas, decode };
};
describe('文档位图规范化', () => {
  it('方向由解码器校正，并且长边和总像素受限', async () => {
    const { result, close, canvas, decode } = await normalize({ width: 10000, height: 8000 });
    await expect(result).resolves.toMatchObject({ width: 3072, height: 2457, source: 'file', format: 'image/png' });
    expect(canvas).toHaveBeenCalledWith(3072, 2457);
    expect(decode).toHaveBeenCalledWith(expect.any(Blob), { imageOrientation: 'from-image' });
    expect(close).toHaveBeenCalledOnce();
  });
  it('编码失败同样释放位图', async () => {
    const { result, close } = await normalize({ width: 800, height: 1000 }, true);
    await expect(result).rejects.toThrow();
    expect(close).toHaveBeenCalledOnce();
  });
  it('异常的无效尺寸不交给 OCR', async () => {
    const { result, close } = await normalize({ width: 0, height: 1000 });
    await expect(result).rejects.toMatchObject({ reason: 'document_corrupted' });
    expect(close).toHaveBeenCalledOnce();
  });
});
