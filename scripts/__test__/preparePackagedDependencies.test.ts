/** 中文：打包必须使用生产锁文件，不能让构建器浮动解析远端依赖版本。 */
import {expect,it} from 'vitest';
import packageJson from '../../package.json';
it('共享预构建准备冻结的生产依赖，忽略安装脚本避免递归',async()=>{
 const m=await import('../preparePackagedDependencies').catch(()=>null);expect(m?.packagedDependencyArgs).toBeTypeOf('function');
 expect(m!.packagedDependencyArgs('/app')).toEqual(['--dir','/app','install','--ignore-workspace','--prod','--frozen-lockfile','--ignore-scripts']);
 expect(packageJson.scripts.prebuild).toContain('prepare:app-deps');
});
