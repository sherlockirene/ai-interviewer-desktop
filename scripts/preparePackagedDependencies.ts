/** 中文：复用已有生产锁文件/补丁准备，防止Mac构建器改用npm浮动解析依赖。 */
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pruneLocalOcrRuntime } from './pruneLocalOcrRuntime';
import { main } from '../package.json';
import { getDevFolder } from '../src/lib/electron-app/release/utils/path';
import { prepareWindowsTestApp as preparePackagedApp } from './prepareWindowsTestApp';
/** 中文：生产安装只用锁定版本，不执行生命周期脚本或继承父工作区。 */
export const packagedDependencyArgs = (appDirectory: string): string[] => [
  '--dir',
  appDirectory,
  'install',
  '--ignore-workspace',
  '--prod',
  '--frozen-lockfile',
  '--ignore-scripts',
];
/** 中文：只操作生成的应用目录，不修改开发依赖树。 */
export const preparePackagedDependencies = async () => {
  const root = process.cwd();
  const appDirectory = resolve(getDevFolder(main));
  await preparePackagedApp({ projectRoot: root, appDirectory });
  const cli = process.env.npm_execpath;
  if (!cli || !/\.(?:c?js|mjs)$/.test(cli))
    throw new Error('run_with_pnpm_required');
  const result = spawnSync(
    process.execPath,
    [cli, ...packagedDependencyArgs(appDirectory)],
    { stdio: 'inherit' }
  );
  if (result.status !== 0)
    throw new Error('packaged_dependency_install_failed');
  await pruneLocalOcrRuntime(appDirectory,`${process.platform==='win32'?'win':process.platform}-${process.arch}`);
};
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  void preparePackagedDependencies().catch(() => {
    process.stderr.write('packaged_dependency_prepare_failed\n');
    process.exitCode = 1;
  });
