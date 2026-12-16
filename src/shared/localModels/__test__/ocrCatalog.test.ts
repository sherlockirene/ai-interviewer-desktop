/** 中文：两种 OCR 独立模型资源，复用应用运行库，不重复下载可执行内容。 */
import {expect,it} from 'vitest';
import {LOCAL_MODEL_CATALOG} from '../catalog';
it('declares Tesseract and Small with fixed resource identities and native package versions',()=>{
 const models=LOCAL_MODEL_CATALOG.filter(m=>m.capability==='ocr');
 expect(models.map(m=>m.id)).toEqual(['local-tesseract','local-ppocr']);
 expect(models.every(m=>m.runtime.packages?.length)).toBe(true);
 expect(models[1].files.map(f=>f.relativePath)).toEqual(['models/ppocr/det-inference.onnx','models/ppocr/rec-inference.onnx','models/ppocr/ppocrv6_dict.txt']);
 expect(models[1].sizeBytes).toBe(31_114_837);
});
