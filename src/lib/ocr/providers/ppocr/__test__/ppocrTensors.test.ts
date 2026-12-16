/** 中文：固定 CTC 空白/重复规则和官方 BGR 输入，避免版本字典错配。 */
import { expect, it } from 'vitest';
it('decodes repeats separated by blank and rejects a mismatched dictionary', async () => {
 const m = await import('../ppocrTensors').catch(() => null);
 expect(m?.decodeCtc).toBeTypeOf('function');
 const data = new Float32Array([0,1,0,0, 0,1,0,0, 1,0,0,0, 0,1,0,0, 0,0,1,0]);
 expect(m!.decodeCtc(data, [1,5,4], ['甲','乙'])).toMatchObject({text:'甲甲乙',confidence:1});
 expect(()=>m!.decodeCtc(data,[1,5,5],['甲','乙'])).toThrow('ocr_dictionary_mismatch');
 expect(Array.from(m!.toChw(new Uint8Array([10,20,30]), 1, 1, [0,0,0], [1,1,1]))).toEqual([
  expect.closeTo(30/255,6),expect.closeTo(20/255,6),expect.closeTo(10/255,6)]);
});
