/** 中文：使用 electron-builder 同一 TS 配置加载器，防止应用别名/ESM 语法导致发布配置失效。 */
import {spawnSync} from 'node:child_process';import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join,resolve} from 'node:path';import {expect,it} from 'vitest';
it('loads the release configuration with the builder CommonJS compiler',async()=>{
 const cache=await mkdtemp(join(tmpdir(),'ocr-builder-config-'));
 try {
  const script='const {loadTsConfig}=require("config-file-ts"); const config=loadTsConfig(process.argv[1],process.argv[2]); if(!config || typeof config.afterPack!=="function") process.exit(2);';
  const result=spawnSync(process.execPath,['-e',script,resolve('electron-builder.ts'),cache],{encoding:'utf8',timeout:45000});
  expect(result.status,result.stdout+'\n'+result.stderr).toBe(0);
 }finally{await rm(cache,{recursive:true,force:true});}
},50000);
