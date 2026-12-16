/** 中文：在空安装目录模拟运行库，必须拒绝误带模型和破损平台库。 */
import {createHash} from 'node:crypto';
import {mkdtemp,mkdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {expect,it} from 'vitest';
import {LOCAL_MODEL_CATALOG} from 'shared/localModels/catalog';
import {verifyLocalModelRuntimeResources} from '../verifyRuntimeResources';
it('无大模型的完整运行库可交付，误带模型或被修改时阻断',async()=>{
 const root=await mkdtemp(join(tmpdir(),'model-package-'));
 try{
  for(const model of LOCAL_MODEL_CATALOG.filter(model=>!model.runtime.packages)){const dir=join(root,model.runtime.directory);await mkdir(join(dir,'runtime'),{recursive:true});const names=model.runtime.requiredFiles.map(file=>file.replace('runtime/','')); const data=Buffer.from('fixture');const files=[];for(const name of names){await writeFile(join(dir,'runtime',name),data);files.push({relativePath:`runtime/${name}`,sizeBytes:data.length,sha256:createHash('sha256').update(data).digest('hex')});}await writeFile(join(dir,'manifest.json'),JSON.stringify({target:'win-x64',runtimeVersion:model.runtime.version,modelVersion:model.version,files:[...files,...model.files]}));}
  expect(()=>verifyLocalModelRuntimeResources(root,'win-x64',LOCAL_MODEL_CATALOG.filter(model=>!model.runtime.packages))).not.toThrow();
  await mkdir(join(root,'local-tts/models'));expect(()=>verifyLocalModelRuntimeResources(root,'win-x64',LOCAL_MODEL_CATALOG.filter(model=>!model.runtime.packages))).toThrow('local_model_package_contains_models');expect(()=>verifyLocalModelRuntimeResources(root,'win-x64',LOCAL_MODEL_CATALOG.filter(model=>!model.runtime.packages),{allowDevelopmentModels:true})).not.toThrow();await rm(join(root,'local-tts/models'),{recursive:true});
  await writeFile(join(root,'local-tts/runtime/sherpa-onnx.node'),'tampered');expect(()=>verifyLocalModelRuntimeResources(root,'win-x64',LOCAL_MODEL_CATALOG.filter(model=>!model.runtime.packages))).toThrow('local_model_package_integrity_failed');
 }finally{await rm(root,{recursive:true,force:true});}
});
