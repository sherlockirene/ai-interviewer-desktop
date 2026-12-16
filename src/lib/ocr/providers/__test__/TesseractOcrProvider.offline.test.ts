/** 中文：Electron 的语言字符串会走 fetch，必须使用受控只读缓存，禁止隐式联网。 */
import {mkdtemp,writeFile,rm} from 'node:fs/promises';import {join} from 'node:path';import {tmpdir} from 'node:os';
import { expect, it, vi } from 'vitest';
const createWorker = vi.hoisted(() => vi.fn());
vi.mock('tesseract.js', () => ({ createWorker }));
import { TesseractOcrProvider } from '../TesseractOcrProvider';
const image = { image: new Uint8Array([1]), format: 'image/png' as const, width: 1, height: 1, source: 'region' as const };
it('uses only the controlled read-only language cache and blocks the SDK download fallback', async () => {
 const root=await mkdtemp(join(tmpdir(),'tesseract-offline-'));
 try{
  await writeFile(join(root,'eng.traineddata'),new Uint8Array([1,2]));await writeFile(join(root,'chi_sim.traineddata'),new Uint8Array([3,4]));
  createWorker.mockResolvedValue({ recognize: async () => ({ data: { text: '识别结果' } }) });
  const provider = new TesseractOcrProvider('eng+chi_sim', { languageDirectory: root });
  await expect(provider.recognize(image)).resolves.toMatchObject({ text: '识别结果' });
  expect(createWorker).toHaveBeenCalledWith('eng+chi_sim',1,{cachePath:root,langPath:'local-ocr://offline-only',cacheMethod:'readOnly',gzip:false,errorHandler:expect.any(Function)});
  createWorker.mockClear();
  await expect(new TesseractOcrProvider('missing',{languageDirectory:root}).recognize(image)).rejects.toThrow();expect(createWorker).not.toHaveBeenCalled();
  await expect(new TesseractOcrProvider().recognize(image)).rejects.toThrow('ocr_local_resources_missing');expect(createWorker).not.toHaveBeenCalled();
 }finally{await rm(root,{recursive:true,force:true});}
});
