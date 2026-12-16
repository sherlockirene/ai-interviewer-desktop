/** 中文：真实 OpenCV 后处理边界，不依赖网络或模型权重。 */
import { expect, it } from 'vitest';
it('extracts a confident rectangle and rejects low confidence maps', async () => {
  const module = await import('../ppocrGeometry').catch(() => null);
  expect(module?.detectBoxes).toBeTypeOf('function');
  const data = new Float32Array(64 * 64);
  for (let y = 20; y < 35; y++) for (let x = 10; x < 50; x++) data[y * 64 + x] = .9;
  const boxes = await module!.detectBoxes(data, 64, 64, 128, 128);
  expect(boxes).toHaveLength(1);
  expect(boxes[0].x).toBeLessThan(20);
  expect(boxes[0].width).toBeGreaterThan(80);
  expect(await module!.detectBoxes(data.map(v => v / 4), 64,64,128,128)).toEqual([]);
  await expect(module!.detectBoxes(data, 63,64,128,128)).rejects.toThrow('ocr_output_invalid');
});
