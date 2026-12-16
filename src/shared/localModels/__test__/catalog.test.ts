/** 中文：模型声明独立于应用版本，拒绝远程执行代码和不安全路径。 */
import { expect, it } from 'vitest';
const load = () => import('../catalog').catch(() => null);
it('提供STT/TTS模型及固定文件摘要，下载中不包含运行库', async () => {
  const m = await load();
  expect(m?.LOCAL_MODEL_CATALOG).toHaveLength(4);
  for (const model of m?.LOCAL_MODEL_CATALOG ?? []) {
    expect(model.files.length).toBeGreaterThan(0);
    expect(model.files.every(file => file.relativePath.startsWith('models/') && /^[a-f0-9]{64}$/.test(file.sha256))).toBe(true);
    expect(model.sizeBytes).toBe(model.files.reduce((n, file) => n + file.sizeBytes, 0));
  }
});
it('验证目标文件路径和大小，拒绝越界或可执行文件', async () => {
  const m = await load();
  expect(m?.validateLocalModelFile).toBeTypeOf('function');
  for (const relativePath of ['../evil', '/tmp/evil', 'models/../evil', 'models/a.dll', 'models/a\\b']) {
    expect(() => m!.validateLocalModelFile({ relativePath, sizeBytes: 1, sha256: 'a'.repeat(64) })).toThrow();
  }
  expect(() => m!.validateLocalModelFile({ relativePath: 'models/test/model.onnx', sizeBytes: 1, sha256: 'a'.repeat(64) })).not.toThrow();
});
it('统一目录包含可独立下载的 Tesseract 中英文语言资源', async () => {
 const module = await load();
 const model = module?.LOCAL_MODEL_CATALOG.find(item => item.id === 'local-tesseract');
 expect(model?.capability).toBe('ocr');
 expect(model?.files.map(file => file.relativePath)).toEqual(['models/tesseract/eng.traineddata', 'models/tesseract/chi_sim.traineddata']);
});
