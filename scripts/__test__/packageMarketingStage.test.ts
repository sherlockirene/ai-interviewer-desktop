// 静态演示发布仅收集声明目录，校验摘要并拒绝覆盖不一致的版本。
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { packageMarketingStage, verifyMarketingStage } from '../packageMarketingStage';
const roots:string[]=[];
afterEach(async()=>{for(const root of roots) await rm(root,{recursive:true,force:true});roots.length=0;});
async function fixture(){const root=await mkdtemp(join(tmpdir(),'marketing-stage-'));roots.push(root);const source=join(root,'source');await mkdir(join(source,'assets'),{recursive:true});await writeFile(join(source,'iframe.html'),'<html>demo</html>');await writeFile(join(source,'index.json'),JSON.stringify({entries:{'marketing-product-stage--website':{id:'marketing-product-stage--website'}}}));await writeFile(join(source,'assets','demo.js'),'export const demo = 1');await writeFile(join(source,'.env'),'SECRET=not-public');const poster=join(root,'poster.png');await writeFile(poster,'PNG');return{root,source,poster,destination:join(root,'public'),desktopVersion:'0.2.9',sourceCommit:'a'.repeat(40),fixtureVersion:8};}
it('packages a versioned allowlist and rejects mutated assets and collisions',async()=>{const options=await fixture();const manifest=await packageMarketingStage(options);expect(manifest.assets.some(asset=>asset.path==='.env')).toBe(false);await expect(verifyMarketingStage(join(options.destination,manifest.directory))).resolves.toMatchObject({sourceCommit:options.sourceCommit});await writeFile(join(options.destination,manifest.directory,'assets/demo.js'),'tampered');await expect(verifyMarketingStage(join(options.destination,manifest.directory))).rejects.toThrow('digest');await expect(packageMarketingStage(options)).rejects.toThrow('collision');});
it('rejects missing versions and non-marketing Story entries',async()=>{const options=await fixture();await expect(packageMarketingStage({...options,desktopVersion:''})).rejects.toThrow('version');await writeFile(join(options.source,'index.json'),JSON.stringify({entries:{'full-application--normal':{}}}));await expect(packageMarketingStage(options)).rejects.toThrow('marketing');});
it('rejects a manifest whose version directory does not match its source commit', async () => {
  const options = await fixture();
  const manifest = await packageMarketingStage(options);
  const manifestPath = join(options.destination, manifest.directory, 'manifest.json');
  const changed = JSON.parse(await readFile(manifestPath, 'utf8')) as {
    directory: string;
  };
  changed.directory = '0.2.9-bbbbbbbbbbbb';
  await writeFile(manifestPath, JSON.stringify(changed));

  await expect(
    verifyMarketingStage(join(options.destination, manifest.directory))
  ).rejects.toThrow('invalid marketing manifest');
});
