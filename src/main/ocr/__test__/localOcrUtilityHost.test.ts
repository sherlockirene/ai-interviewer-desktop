/** 中文：Worker 验证资源后才执行；错误只返回稳定码，迟到结果由上层请求身份隔离。 */
import { mkdtemp,writeFile,rm,mkdir } from 'node:fs/promises';import {join} from 'node:path';import {tmpdir} from 'node:os';import {createHash} from 'node:crypto';
import type {LocalOcrWorkerRequest} from '../localOcrProtocol';
import {expect,it,vi} from 'vitest';
it('verifies fixed resources before loading any native model',async()=>{
 const module=await import('../localOcrUtilityHost').catch(()=>null);
 expect(module?.verifyOcrModelData).toBeTypeOf('function');
 const root=await mkdtemp(join(tmpdir(),'ocr-host-'));const data=Buffer.from('valid');
 const model={files:[{relativePath:'models/data',sizeBytes:5,sha256:createHash('sha256').update(data).digest('hex')}]};
 try{await mkdir(join(root,'models'));await writeFile(join(root,'models/data'),'wrong');
 await expect(module!.verifyOcrModelData(root,model)).rejects.toThrow('ocr_local_resources_invalid');
 await writeFile(join(root,'models/data'),data);await expect(module!.verifyOcrModelData(root,model)).resolves.toBeUndefined();
 }finally{await rm(root,{recursive:true,force:true});}
});
it('returns standard results, reuses one adapter and redacts unexpected errors',async()=>{
 const {attachLocalOcrUtilityHost}=await import('../localOcrUtilityHost');
 let receive:(event:{data:LocalOcrWorkerRequest})=>void=()=>{};
 const postMessage=vi.fn();const recognize=vi.fn().mockResolvedValueOnce({text:'结果'}).mockRejectedValueOnce(new Error('/secret/path'));
 const create=vi.fn(async()=>({recognize}));
 attachLocalOcrUtilityHost({on:(_event,callback)=>{receive=callback;},postMessage},create);
 const request={requestId:'1',providerId:'local-ppocr',modelRoot:'/trusted',input:{image:new Uint8Array([1]),format:'image/png' as const,width:1,height:1,source:'region' as const}};
 await receive({data:request});await vi.waitFor(()=>expect(postMessage).toHaveBeenCalledWith({requestId:'1',ok:true,result:{text:'结果'}}));
 await receive({data:{...request,requestId:'2'}});await vi.waitFor(()=>expect(postMessage).toHaveBeenCalledWith({requestId:'2',ok:false,reason:'ocr_local_failed'}));
 expect(create).toHaveBeenCalledTimes(1);
});
it('拒绝并发消息时不释放仍在执行的占用标志',async()=>{
 const {attachLocalOcrUtilityHost}=await import('../localOcrUtilityHost');
 let receive:(event:{data:LocalOcrWorkerRequest})=>void=()=>{};let release:(value:{text:string})=>void=()=>{};
 const pending=new Promise<{text:string}>(resolve=>{release=resolve;});const recognize=vi.fn(()=>pending);const postMessage=vi.fn();
 attachLocalOcrUtilityHost({on:(_event,callback)=>{receive=callback;},postMessage},async()=>({recognize}));
 const request={providerId:'local-ppocr',modelRoot:'/trusted',requestId:'1',input:{image:new Uint8Array([1]),format:'image/png' as const,width:1,height:1,source:'region' as const}};
 receive({data:request});await vi.waitFor(()=>expect(recognize).toHaveBeenCalledTimes(1));
 receive({data:{...request,requestId:'2'}});receive({data:{...request,requestId:'3'}});
 release({text:'ok'});await vi.waitFor(()=>expect(postMessage).toHaveBeenCalledTimes(3));
 expect(recognize).toHaveBeenCalledTimes(1);
});
