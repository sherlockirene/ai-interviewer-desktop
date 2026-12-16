/** 中文：组合根按资源管理器拒绝未部署模型，不绕过设置选择回退引擎。 */
import { expect,it,vi } from 'vitest';
const mocks=vi.hoisted(()=>({handle:vi.fn(),fork:vi.fn()}));
vi.mock('electron',()=>({app:{getAppPath:()=>'/app',isPackaged:true},ipcMain:{handle:mocks.handle},utilityProcess:{fork:mocks.fork}}));
it('registers both adapters and rejects missing data before creating a process',async()=>{
 const module=await import('../registerPackagedLocalOcrIpc').catch(()=>null);
 expect(module?.registerPackagedLocalOcrIpc).toBeTypeOf('function');
 const dispose=module!.registerPackagedLocalOcrIpc({modelRoot:id=>'/trusted/'+id,getState:()=>({prompted:true,models:[]})});
 const recognize=mocks.handle.mock.calls.find(([channel])=>channel==='ocr:provider:recognize')?.[1]??mocks.handle.mock.calls[0][1];
 for(const providerId of ['local-tesseract','local-ppocr'])await expect(recognize(null,{providerId,requestId:providerId,input:{image:new Uint8Array([1]),format:'image/png',width:1,height:1,source:'region'}})).rejects.toThrow('ocr_local_resources_missing');
 expect(mocks.fork).not.toHaveBeenCalled();dispose();
});
