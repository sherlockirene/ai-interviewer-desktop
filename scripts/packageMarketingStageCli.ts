// 工作区宣传资源准备入口；只将干净桌面提交对应的构建复制到官网静态目录。
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { DEMO_DATA_VERSION } from '../src/renderer/features/demoData/constants';
import { packageMarketingStage } from './packageMarketingStage';

/** 在工作区构建后执行，拒绝脏源码与不对应的版本标识。 */
async function main() {
  const root = process.cwd();
  const status = execFileSync(
    'git',
    ['status', '--porcelain', '--untracked-files=normal'],
    { cwd: root, encoding: 'utf8' }
  ).trim();
  if (status) throw new Error('请先提交桌面源码，保证演示构建对应确定提交');
  const sourceCommit = execFileSync('git', ['rev-parse', 'HEAD'], {
    cwd: root,
    encoding: 'utf8',
  }).trim();
  const { version } = JSON.parse(
    await readFile(resolve(root, 'package.json'), 'utf8')
  );
  const manifest = await packageMarketingStage({
    source: resolve(root, 'storybook-static-marketing'),
    poster: resolve(
      root,
      '../interviewer_back/packages/web/public/marketing/software-landing.png'
    ),
    destination: resolve(
      root,
      '../interviewer_back/packages/web/public/product-demo'
    ),
    desktopVersion: version,
    sourceCommit,
    fixtureVersion: DEMO_DATA_VERSION,
  });
  process.stdout.write(
    `宣传资源已校验：${manifest.directory}，${manifest.assets.length} 个文件\n`
  );
}
void main().catch(error => {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`
  );
  process.exitCode = 1;
});
