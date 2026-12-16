// 可跨主机复制的发布清单；只允许平台白名单文件并校验真实摘要。
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import {
  mkdir,
  readFile,
  realpath,
  rename,
  stat,
  writeFile,
} from 'node:fs/promises';
import { basename, isAbsolute, join, relative, resolve } from 'node:path';
import type { ReleaseIdentity } from './releaseIdentity';

export type ReleasePlatform = 'mac' | 'windows';
export type ReleaseArch = 'arm64' | 'x64';
export interface ReleaseManifest {
  schema: 1;
  version: string;
  tag: string;
  commit: string;
  platform: ReleasePlatform;
  arch: ReleaseArch;
  directory: string;
  files: { name: string; size: number; sha256: string }[];
}

/** 流式计算摘要，避免把数百 MB 的安装包整体读入内存。 */
export const digestFile = async (
  path: string,
  algorithm = 'sha256',
  encoding: 'hex' | 'base64' = 'hex'
): Promise<string> => {
  const digest = createHash(algorithm);
  for await (const chunk of createReadStream(path)) digest.update(chunk);
  return digest.digest(encoding);
};

/** 允许的 Windows 文件与安装器名称必须绑定当前公开版本。 */
export const windowsReleaseFiles = (version: string): string[] => [
  `ai-interviewer-v${version}-windows-x64-setup.exe`,
  `ai-interviewer-v${version}-windows-x64-setup.exe.blockmap`,
  'latest.yml',
  'build.json',
  'native-smoke.json',
  'SHA256SUMS.txt',
];

const assertNames = (
  platform: ReleasePlatform,
  arch: ReleaseArch,
  version: string,
  names: string[]
): void => {
  const prefix = `ai-interviewer-v${version}-mac-${arch}`;
  const required =
    platform === 'windows'
      ? windowsReleaseFiles(version)
      : [`${prefix}.dmg`, `${prefix}.zip`];
  const allowed =
    platform === 'windows'
      ? required
      : [...required, `${prefix}.dmg.blockmap`, `${prefix}.zip.blockmap`];
  if (
    (platform === 'windows' && arch !== 'x64') ||
    names.some(name => !allowed.includes(name)) ||
    new Set(names).size !== names.length
  ) {
    throw new Error('release_file_not_allowed');
  }
  if (required.some(name => !names.includes(name)))
    throw new Error('release_files_missing');
};

const directoryInDist = (root: string, directory: string): string => {
  const path = relative(resolve(root, 'dist'), resolve(directory));
  if (
    !path ||
    isAbsolute(path) ||
    path === '..' ||
    path.startsWith('..\\') ||
    path.startsWith('../')
  ) {
    throw new Error('release_directory_invalid');
  }
  return path.split('\\').join('/');
};

const readFiles = async (root: string, directory: string, names: string[]) => {
  const realDirectory = await realpath(directory);
  directoryInDist(await realpath(root), realDirectory);
  const result: ReleaseManifest['files'] = [];
  for (const name of names) {
    if (basename(name) !== name || name.includes('\\') || name.includes('/'))
      throw new Error('release_file_not_allowed');
    const path = join(directory, name);
    if ((await realpath(path)) !== join(realDirectory, name))
      throw new Error('release_symlink_not_allowed');
    const info = await stat(path);
    if (!info.isFile() || info.size < 1) throw new Error('release_file_empty');
    result.push({ name, size: info.size, sha256: await digestFile(path) });
  }
  return result;
};

/** 仅在成功构建后原子更新本平台本架构的清单，不覆盖历史安装包。 */
export const writeReleaseManifest = async (
  root: string,
  identity: ReleaseIdentity,
  platform: ReleasePlatform,
  arch: ReleaseArch,
  directory: string,
  names: string[]
): Promise<ReleaseManifest> => {
  const portableDirectory = directoryInDist(root, directory);
  assertNames(platform, arch, identity.version, names);
  const manifest: ReleaseManifest = {
    schema: 1,
    version: identity.version,
    tag: identity.tag,
    commit: identity.commit,
    platform,
    arch,
    directory: portableDirectory,
    files: await readFiles(root, directory, names),
  };
  await mkdir(join(root, 'dist'), { recursive: true });
  const target = join(root, 'dist', `release-${platform}-${arch}.json`);
  const temporary = `${target}.${process.pid}.tmp`;
  await writeFile(temporary, `${JSON.stringify(manifest, null, 2)}\n`, {
    flag: 'wx',
  });
  await rename(temporary, target);
  return manifest;
};

/** 重新校验跨主机回传或待上传文件；过期清单只表示该平台尚未构建。 */
export const readReleaseManifest = async (
  root: string,
  platform: ReleasePlatform,
  arch: ReleaseArch,
  identity: ReleaseIdentity
): Promise<ReleaseManifest | null> => {
  let raw: string;
  try {
    raw = await readFile(
      join(root, 'dist', `release-${platform}-${arch}.json`),
      'utf8'
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
  const manifest: ReleaseManifest = JSON.parse(raw);
  if (manifest.version !== identity.version) return null;
  return verifyReleaseManifest(root, manifest, identity, platform, arch);
};

/** 回传文件校验成功之前不能保存可信清单。 */
export const verifyReleaseManifest = async (
  root: string,
  manifest: ReleaseManifest,
  identity: ReleaseIdentity,
  platform: ReleasePlatform,
  arch: ReleaseArch
): Promise<ReleaseManifest> => {
  if (
    manifest.schema !== 1 ||
    manifest.version !== identity.version ||
    manifest.platform !== platform ||
    manifest.arch !== arch ||
    manifest.commit !== identity.commit ||
    manifest.tag !== identity.tag ||
    typeof manifest.directory !== 'string' ||
    !Array.isArray(manifest.files)
  ) {
    throw new Error('release_manifest_identity_mismatch');
  }
  const directory = resolve(root, 'dist', manifest.directory);
  directoryInDist(root, directory);
  assertNames(
    platform,
    arch,
    identity.version,
    manifest.files.map(file => file.name)
  );
  const actual = await readFiles(
    root,
    directory,
    manifest.files.map(file => file.name)
  );
  if (
    actual.some(
      (file, index) =>
        file.size !== manifest.files[index].size ||
        file.sha256 !== manifest.files[index].sha256
    )
  ) {
    throw new Error('release_artifact_mismatch');
  }
  return manifest;
};
