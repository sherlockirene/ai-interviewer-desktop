// 中文：确保 OSS 文本对象以内容字节上传，而不是按文件路径解析。
import { expect, it, vi } from 'vitest';
import { createMarketingStageOssStorage } from '../marketingStageOssStorage';

it('uploads text objects as UTF-8 bytes', async () => {
  const put = vi.fn(async () => undefined);
  const storage = createMarketingStageOssStorage({
    head: vi.fn(async () => ({ meta: { sha256: 'remote-digest' } })),
    put,
  });
  const pointer = '{"protocolVersion":1}\n';

  await storage.putText('product-demo/current.json', pointer, {
    sha256: 'pointer-digest',
    contentType: 'application/json; charset=utf-8',
    cacheControl: 'no-store',
  });

  expect(put).toHaveBeenCalledTimes(1);
  const [key, body, options] = put.mock.calls[0];
  expect(key).toBe('product-demo/current.json');
  expect(Buffer.isBuffer(body)).toBe(true);
  expect((body as Buffer).toString('utf8')).toBe(pointer);
  expect(options).toEqual({
    meta: { sha256: 'pointer-digest' },
    headers: {
      'x-oss-object-acl': 'public-read',
      'Cache-Control': 'no-store',
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
});
