/** 中文：声明驱动 OCR 服务发现，第三个 Local 服务不需要修改业务分支。 */
import {expect,it} from 'vitest';
it('projects local OCR resources and supports another declared service',async()=>{
 const module=await import('../providerCapabilities').catch(()=>null);
 expect(module?.OCR_SERVICE_CAPABILITIES).toBeDefined();
 expect(module!.OCR_SERVICE_CAPABILITIES.map(s=>s.providerId)).toEqual(['local-tesseract','local-ppocr']);
 const fixture={id:'fixture-ocr',domains:['ocr'] as const,ui:{displayName:'Fixture'},ocrServices:[{serviceId:'scan',displayName:'Fixture',sources:['local'] as const,resource:{modelId:'data-v2',version:'2'}}]};
 expect(module!.buildOcrServiceCapabilities([fixture])).toEqual([{providerId:'fixture-ocr',...fixture.ocrServices[0]}]);
 expect(()=>module!.buildOcrServiceCapabilities([fixture,fixture])).toThrow('ocr_service_duplicate');
});
