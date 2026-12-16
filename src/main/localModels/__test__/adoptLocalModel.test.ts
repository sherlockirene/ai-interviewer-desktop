/** 中文：扁平语言缓存按精确摘要导入，不能把任意同名文件视为已部署。 */
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { expect, it } from 'vitest';
import { adoptLocalModel } from '../adoptLocalModel';
it('imports declared files from a trusted old layout and rejects changed bytes', async () => {
 const root = await mkdtemp(join(tmpdir(), 'ocr-adopt-'));
 const source = join(root, 'eng.traineddata'); const bytes = Buffer.from('known-data');
 const relative = 'models/tesseract/eng.traineddata';
 const model = { id: 'local-test', capability: 'ocr' as const, name: 'Fixture', version: 'v1', sizeBytes: bytes.length,
  runtime: { directory: 'fixture', version: '1', targets: [], requiredFiles: [] },
  files: [{ relativePath: relative, sizeBytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }] };
 try {
  await writeFile(source, bytes);
  expect(await adoptLocalModel(model, undefined, join(root, 'deployed'), { [relative]: source })).toBe(true);
  expect(await readFile(join(root, 'deployed', relative))).toEqual(bytes);
  await writeFile(source, Buffer.from('bad-content'));
  expect(await adoptLocalModel(model, undefined, join(root, 'bad'), { [relative]: source })).toBe(false);
 } finally { await rm(root, { recursive: true, force: true }); }
});
