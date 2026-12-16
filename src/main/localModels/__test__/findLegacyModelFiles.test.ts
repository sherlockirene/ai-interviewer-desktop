/** 中文：旧缓存发现只返回摘要正确的文件，不接纳同名错误版本。 */
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { expect, it } from 'vitest';
it('finds trusted flat language data and ignores changed bytes', async () => {
 const module = await import('../findLegacyModelFiles').catch(() => null);
 expect(module?.findLegacyModelFiles).toBeTypeOf('function');
 const root = await mkdtemp(join(tmpdir(), 'ocr-cache-'));
 const bytes = Buffer.from('known');
 const model = { id: 'fixture', capability: 'ocr' as const, name: 'Fixture', version: '1', sizeBytes: bytes.length,
  runtime: { directory: 'fixture', version: '1', requiredFiles: [], targets: [] },
  files: [{ relativePath: 'models/tesseract/eng.traineddata', sizeBytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }] };
 try {
  await writeFile(join(root, 'eng.traineddata'), bytes);
  expect(await module!.findLegacyModelFiles(model, [root])).toEqual({ 'models/tesseract/eng.traineddata': join(root, 'eng.traineddata') });
  await writeFile(join(root, 'eng.traineddata'), Buffer.from('other'));
  expect(await module!.findLegacyModelFiles(model, [root])).toEqual({});
 } finally { await rm(root, { recursive: true, force: true }); }
});
