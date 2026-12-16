/** 中文：只裁剪生成的应用依赖，保留当前平台 CPU 库，不改开发目录。 */
import {mkdtemp,mkdir,writeFile,rm,access} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {expect,it} from 'vitest';import packageJson from '../../package.json';
it('ships native OCR dependencies and prunes other target binaries',async()=>{
 const module=await import('../pruneLocalOcrRuntime').catch(()=>null);
 expect(module?.pruneLocalOcrRuntime).toBeTypeOf('function');
 expect(packageJson.dependencies.sharp).toBe('0.34.5');
 const root=await mkdtemp(join(tmpdir(),'packaged-ocr-'));
 const base=join(root,'node_modules/onnxruntime-node');
 try{
 for(const path of ['bin/napi-v6/darwin/arm64/a.node','bin/napi-v6/win32/x64/b.node','package.json']){await mkdir(join(base,path,'..'),{recursive:true});await writeFile(join(base,path),'{}');}
 await module!.pruneLocalOcrRuntime(root,'darwin-arm64');
 await expect(access(join(base,'bin/napi-v6/darwin/arm64/a.node'))).resolves.toBeUndefined();
 await expect(access(join(base,'bin/napi-v6/win32'))).rejects.toThrow();
 }finally{await rm(root,{recursive:true,force:true});}
});
