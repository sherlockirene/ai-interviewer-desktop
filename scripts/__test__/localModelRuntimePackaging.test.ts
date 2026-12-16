/** 中文：所有安装包仅包含平台运行库和受信清单，不携带大模型。 */
import { expect, it } from 'vitest';
import config from '../../electron-builder';
import windowsTest from '../../electron-builder.windows-test';
import {createWindowsReleaseConfiguration,resolveWindowsReleaseBuild} from '../windowsReleaseBuild';
import packageJson from '../../package.json';
it('Mac与Windows正式/测试包共用runtime-only资源声明',()=>{
 const env={WINDOWS_RELEASE_VERSION:'0.2.10',GITHUB_SHA:'a'.repeat(40),API_BASE_URL:'https://api.example.com',WINDOWS_UPDATE_BASE_URL:'https://downloads.example.com/releases/windows/x64',WINDOWS_SIGNING_MODE:'unsigned'};
 const windows=createWindowsReleaseConfiguration(resolveWindowsReleaseBuild(env),env);
 for(const c of [config,windowsTest,windows]){
  for(const name of ['local-stt','local-tts']) expect(c.extraResources).toContainEqual({from:`resources/${name}`,to:name,filter:['runtime/**/*','manifest.json']});
 }
 expect(packageJson.scripts['sync:local-stt-assets']).toContain('sync-local-model-runtimes');
 expect(packageJson.scripts['sync:local-tts-assets']).toContain('sync-local-model-runtimes');
});
