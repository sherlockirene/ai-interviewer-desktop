/** 中文：包内依赖运行库必须来自交付目录，禁止借开发 node_modules 掩盖缺文件。 */
import { mkdtemp,mkdir,writeFile,rm } from 'node:fs/promises';
import {join} from 'node:path';import {tmpdir} from 'node:os';
import {expect,it} from 'vitest';
import {verifyLocalModelRuntimeResources} from '../verifyRuntimeResources';
it('validates application package versions and target native files without duplicating WASM',async()=>{
 const root=await mkdtemp(join(tmpdir(),'ocr-package-'));
 const model={id:'fixture',name:'OCR',capability:'ocr' as const,version:'v1',files:[],sizeBytes:0,
 runtime:{directory:'unused',version:'v1',requiredFiles:[],targets:['win-x64'],packages:[{name:'fixture-ocr',version:'2.0',requiredFiles:['bin/{platform}/{arch}/engine.node']}]}};
 const pkg=join(root,'app/node_modules/fixture-ocr');
 try{
 await mkdir(join(pkg,'bin/win32/x64'),{recursive:true});
 await writeFile(join(pkg,'package.json'),JSON.stringify({version:'2.0'}));
 await writeFile(join(pkg,'bin/win32/x64/engine.node'),'native');
 expect(()=>verifyLocalModelRuntimeResources(root,'win-x64',[model])).not.toThrow();
 await rm(join(pkg,'bin/win32/x64/engine.node'));
 expect(()=>verifyLocalModelRuntimeResources(root,'win-x64',[model])).toThrow('local_model_package_runtime_missing');
 await writeFile(join(pkg,'package.json'),JSON.stringify({version:'old'}));
 expect(()=>verifyLocalModelRuntimeResources(root,'win-x64',[model])).toThrow('local_model_package_version_invalid');
 }finally{await rm(root,{recursive:true,force:true});}
});
it('uses the Electron virtual asar filesystem without requiring a build tool at runtime',async()=>{
 const root=await mkdtemp(join(tmpdir(),'ocr-asar-fs-'));const pkg=join(root,'app.asar/node_modules/fixture');
 const model={id:'fixture',name:'OCR',capability:'ocr' as const,version:'1',files:[],sizeBytes:0,runtime:{directory:'none',version:'1',requiredFiles:[],targets:['win-x64'],packages:[{name:'fixture',version:'1',requiredFiles:['worker.js']}]}};
 try{await mkdir(pkg,{recursive:true});await writeFile(join(pkg,'package.json'),JSON.stringify({version:'1'}));await writeFile(join(pkg,'worker.js'),'worker');
 expect(()=>verifyLocalModelRuntimeResources(root,'win-x64',[model])).not.toThrow();
 }finally{await rm(root,{recursive:true,force:true});}
});
it('normalizes asar entry paths to the Windows separator',async()=>{
 const module=await import('../applicationRuntime');
 expect(module.normalizeAsarEntryPath).toBeTypeOf('function');
 expect(module.normalizeAsarEntryPath?.('node_modules/fixture/worker.js','win32')).toBe('node_modules\\fixture\\worker.js');
});
