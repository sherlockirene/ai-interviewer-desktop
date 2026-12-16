// 静态宣传构建的版本、摘要与发布目录边界；不打包管理器、源码或运行配置。
import { createHash, randomUUID } from 'node:crypto';
import {
  copyFile,
  lstat,
  mkdir,
  readFile,
  readdir,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import { dirname, join } from 'node:path';

/** 单次构建的明确输入，不读取环境密钥或宿主设置。 */
export interface MarketingPackageOptions {
  source: string;
  poster: string;
  destination: string;
  desktopVersion: string;
  sourceCommit: string;
  fixtureVersion: number;
}
/** 不可变宣传资源索引，供官网校验版本并定位入口。 */
export interface MarketingStageManifest {
  protocolVersion: 1;
  desktopVersion: string;
  sourceCommit: string;
  fixtureVersion: number;
  directory: string;
  entry: string;
  poster: string;
  assets: Array<{ path: string; sha256: string; bytes: number }>;
}
const allowed = [
  'iframe.html',
  'index.json',
  'vite-inject-mocker-entry.js',
  'assets',
  'sb-common-assets',
];
const digest = (bytes: Uint8Array) =>
  createHash('sha256').update(bytes).digest('hex');
const safePath = (path: string) =>
  /^(?:[a-zA-Z0-9_@.-]+\/)*[a-zA-Z0-9_@.-]+$/.test(path) &&
  !path.split('/').some(part => part === '.' || part === '..');

/** 校验已打包目录的版本和全部资源摘要，拒绝越界路径与符号链接。 */
export async function verifyMarketingStage(
  directory: string
): Promise<MarketingStageManifest> {
  const manifest: MarketingStageManifest = JSON.parse(
    await readFile(join(directory, 'manifest.json'), 'utf8')
  );
  if (
    manifest.protocolVersion !== 1 ||
    manifest.entry !==
      'iframe.html?id=marketing-product-stage--website&viewMode=story' ||
    manifest.poster !== 'poster.png' ||
    typeof manifest.desktopVersion !== 'string' ||
    !/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?$/.test(manifest.desktopVersion) ||
    typeof manifest.sourceCommit !== 'string' ||
    !/^[a-f0-9]{40}$/.test(manifest.sourceCommit) ||
    manifest.directory !==
      `${manifest.desktopVersion}-${manifest.sourceCommit.slice(0, 12)}` ||
    !Number.isSafeInteger(manifest.fixtureVersion) ||
    !Array.isArray(manifest.assets) ||
    !manifest.assets.some(asset => asset.path === 'iframe.html') ||
    !manifest.assets.some(asset => asset.path === manifest.poster)
  )
    throw new Error('invalid marketing manifest');
  for (const asset of manifest.assets) {
    if (
      typeof asset.path !== 'string' ||
      !safePath(asset.path) ||
      !Number.isSafeInteger(asset.bytes) ||
      asset.bytes < 0 ||
      !/^[a-f0-9]{64}$/.test(asset.sha256)
    )
      throw new Error('invalid asset path');
    const path = join(directory, asset.path);
    if (!(await lstat(path)).isFile()) throw new Error('invalid asset type');
    const bytes = await readFile(path);
    if (bytes.length !== asset.bytes || digest(bytes) !== asset.sha256)
      throw new Error(`asset digest mismatch: ${asset.path}`);
  }
  return manifest;
}

/** 收集白名单资源并原子生成版本目录；相同版本可复用，摘要冲突必须失败。 */
export async function packageMarketingStage(
  options: MarketingPackageOptions
): Promise<MarketingStageManifest> {
  if (
    !/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?$/.test(options.desktopVersion) ||
    !/^[a-f0-9]{40}$/.test(options.sourceCommit) ||
    !Number.isSafeInteger(options.fixtureVersion) ||
    options.fixtureVersion < 1
  )
    throw new Error('invalid version metadata');
  const index = JSON.parse(
    await readFile(join(options.source, 'index.json'), 'utf8')
  );
  const entries = Object.keys(index.entries ?? {});
  if (
    !entries.includes('marketing-product-stage--website') ||
    entries.some(entry => !entry.startsWith('marketing-product-stage--'))
  )
    throw new Error('only marketing stories may be packaged');
  const directory = `${options.desktopVersion}-${options.sourceCommit.slice(0, 12)}`;
  await mkdir(options.destination, { recursive: true });
  const temporary = join(options.destination, `.staging-${randomUUID()}`);
  await mkdir(temporary);
  const assets: MarketingStageManifest['assets'] = [];
  const collect = async (relative: string): Promise<void> => {
    const source = join(options.source, relative);
    const stat = await lstat(source);
    if (stat.isSymbolicLink())
      throw new Error('symbolic links cannot be published');
    if (stat.isDirectory()) {
      for (const name of (await readdir(source)).sort())
        await collect(`${relative}/${name}`);
      return;
    }
    if (!stat.isFile() || !safePath(relative))
      throw new Error('invalid build asset');
    const bytes = await readFile(source);
    const target = join(temporary, relative);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(source, target);
    assets.push({ path: relative, sha256: digest(bytes), bytes: bytes.length });
  };
  try {
    for (const entry of allowed) {
      if (await lstat(join(options.source, entry)).catch(() => null))
        await collect(entry);
    }
    const poster = await readFile(options.poster);
    await copyFile(options.poster, join(temporary, 'poster.png'));
    assets.push({
      path: 'poster.png',
      sha256: digest(poster),
      bytes: poster.length,
    });
    const manifest: MarketingStageManifest = {
      protocolVersion: 1,
      desktopVersion: options.desktopVersion,
      sourceCommit: options.sourceCommit,
      fixtureVersion: options.fixtureVersion,
      directory,
      entry: 'iframe.html?id=marketing-product-stage--website&viewMode=story',
      poster: 'poster.png',
      assets: assets.sort((a, b) => a.path.localeCompare(b.path)),
    };
    await writeFile(
      join(temporary, 'manifest.json'),
      `${JSON.stringify(manifest, null, 2)}\n`
    );
    await verifyMarketingStage(temporary);
    const destination = join(options.destination, directory);
    if (await lstat(destination).catch(() => null)) {
      const previous = await verifyMarketingStage(destination).catch(() => {
        throw new Error('version collision: invalid existing assets');
      });
      if (JSON.stringify(previous) !== JSON.stringify(manifest))
        throw new Error('version collision: different build');
    } else await rename(temporary, destination);
    const pointer = join(options.destination, `.current-${randomUUID()}.json`);
    await writeFile(
      pointer,
      `${JSON.stringify({ protocolVersion: 1, manifest: `/product-demo/${directory}/manifest.json` })}\n`
    );
    await rename(pointer, join(options.destination, 'current.json'));
    return manifest;
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}
