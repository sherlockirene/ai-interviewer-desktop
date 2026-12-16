// 按当前版本可用清单上传；不可变文件校验完成后才发布更新入口。
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import {
  type ReleaseManifest,
  digestFile,
  readReleaseManifest,
} from './releaseArtifactManifest';
import type { ReleaseIdentity } from './releaseIdentity';

export type UploadTarget = 'all' | 'mac' | 'windows';
export interface UploadPlan {
  root: string;
  mac: ReleaseManifest[];
  missing: string[];
  windows?: {
    manifest: ReleaseManifest;
    prefix: string;
    feed: string;
    metadata: {
      platform: 'windows';
      arch: 'x64';
      version: string;
      date: string;
      signingMode: 'unsigned';
      status: 'preview';
      windows: { fileSize: string; url: string };
      changelog: string[];
      releases: ReleaseIdentity['releases'];
    };
  };
}

/** Blocks a production mirror unless both Mac architectures and Windows exist. */
export const assertCompleteReleaseUploadPlan = (plan: UploadPlan): void => {
  if (
    plan.missing.length > 0 ||
    !plan.windows ||
    !plan.mac.some(manifest => manifest.arch === 'arm64') ||
    !plan.mac.some(manifest => manifest.arch === 'x64')
  ) {
    throw new Error('release_artifacts_incomplete');
  }
};

/** 校验安装包、原生冒烟、后端/更新配置和实际更新摘要，不能只信文件名。 */
const prepareWindows = async (
  root: string,
  manifest: ReleaseManifest,
  identity: ReleaseIdentity,
  base: string
): Promise<NonNullable<UploadPlan['windows']>> => {
  const directory = join(root, 'dist', manifest.directory);
  const json = async (name: string) =>
    JSON.parse(await readFile(join(directory, name), 'utf8'));
  const build = await json('build.json');
  const prefix = 'releases/windows/x64';
  if (
    build.channel !== 'windows-release' ||
    build.version !== identity.version ||
    build.commit !== identity.commit ||
    build.signingMode !== 'unsigned' ||
    build.apiBaseUrl !== 'https://api.simpleloop.cn' ||
    build.updateBaseUrl?.replace(/\/+$/, '') !== `${base}/${prefix}`
  ) {
    throw new Error('release_windows_build_invalid');
  }
  const smoke = await json('native-smoke.json');
  if (
    smoke.ok !== true ||
    !['sqlite', 'qdrant', 'localStt', 'cleanup'].every(
      key => smoke.checks?.[key] === 'passed'
    )
  ) {
    throw new Error('release_windows_smoke_invalid');
  }
  const name = `ai-interviewer-v${identity.version}-windows-x64-setup.exe`;
  const installer = manifest.files.find(file => file.name === name);
  const sha512 = await digestFile(join(directory, name), 'sha512', 'base64');
  const feed = parse(await readFile(join(directory, 'latest.yml'), 'utf8'));
  if (
    !installer ||
    feed?.version !== identity.version ||
    feed.path !== name ||
    feed.sha512 !== sha512 ||
    !Array.isArray(feed.files) ||
    feed.files.length !== 1 ||
    feed.files[0]?.url !== name ||
    feed.files[0]?.sha512 !== sha512 ||
    feed.files[0]?.size !== installer.size
  ) {
    throw new Error('release_windows_feed_invalid');
  }
  const checksum = await readFile(join(directory, 'SHA256SUMS.txt'), 'utf8');
  if (!checksum.split(/\r?\n/).includes(`${installer.sha256}  ${name}`))
    throw new Error('release_windows_checksum_invalid');
  const path = `v${identity.version}/${name}`;
  feed.path = path;
  feed.files[0].url = path;
  return {
    manifest,
    prefix,
    feed: stringify(feed),
    metadata: {
      platform: 'windows',
      arch: 'x64',
      version: identity.version,
      date: identity.date,
      signingMode: 'unsigned',
      status: 'preview',
      windows: {
        fileSize: `${Math.round(installer.size / 1024 / 1024)} MB`,
        url: `${base}/${prefix}/${path}`,
      },
      changelog: identity.changes,
      releases: identity.releases,
    },
  };
};

/** 只计划当前版本已有且可校验的产物；缺少的平台/架构作为提示返回。 */
export const prepareReleaseUpload = async (
  root: string,
  identity: ReleaseIdentity,
  target: UploadTarget,
  baseUrl: string
): Promise<UploadPlan> => {
  const base = baseUrl.replace(/\/+$/, '');
  if (new URL(base).protocol !== 'https:')
    throw new Error('release_https_required');
  const mac: ReleaseManifest[] = [];
  const missing: string[] = [];
  if (target !== 'windows') {
    for (const arch of ['arm64', 'x64'] as const) {
      const manifest = await readReleaseManifest(root, 'mac', arch, identity);
      if (manifest) mac.push(manifest);
      else missing.push(`Mac ${arch}`);
    }
  }
  const plan: UploadPlan = { root, mac, missing };
  if (target !== 'mac') {
    const manifest = await readReleaseManifest(
      root,
      'windows',
      'x64',
      identity
    );
    if (!manifest) missing.push('Windows x64');
    else plan.windows = await prepareWindows(root, manifest, identity, base);
  }
  return plan;
};

export type RemoteObjectState =
  | { exists: false }
  | { exists: true; sha256?: string };

export interface UploadPorts {
  inspectObject: (key: string) => Promise<RemoteObjectState>;
  putFile: (key: string, path: string, sha256: string) => Promise<void>;
  putText: (key: string, content: string) => Promise<void>;
  publishMac: (manifest: ReleaseManifest) => Promise<void>;
}

interface ImmutableObject {
  key: string;
  path: string;
  sha256: string;
}

/** 所有不可变对象先校验远端身份，再开始写入；冲突时不会部分发布。 */
export const executeReleaseUpload = async (
  plan: UploadPlan,
  ports: UploadPorts
): Promise<void> => {
  const objects: ImmutableObject[] = [];
  if (plan.windows) {
    const { manifest, prefix } = plan.windows;
    for (const file of manifest.files) {
      if (file.name === 'latest.yml') continue;
      objects.push({
        key: `${prefix}/v${manifest.version}/${file.name}`,
        path: join(plan.root, 'dist', manifest.directory, file.name),
        sha256: file.sha256,
      });
    }
  }
  for (const mac of plan.mac) {
    for (const file of mac.files) {
      objects.push({
        key: `releases/v${mac.version}/${file.name}`,
        path: join(plan.root, 'dist', mac.directory, file.name),
        sha256: file.sha256,
      });
    }
  }

  const uploads: ImmutableObject[] = [];
  for (const object of objects) {
    const remote = await ports.inspectObject(object.key);
    if (!remote.exists) {
      uploads.push(object);
      continue;
    }
    if (!remote.sha256)
      throw new Error(`release_remote_artifact_hash_missing: ${object.key}`);
    if (remote.sha256.toLowerCase() !== object.sha256.toLowerCase())
      throw new Error(`release_remote_artifact_conflict: ${object.key}`);
  }

  for (const object of uploads)
    await ports.putFile(object.key, object.path, object.sha256);
  for (const mac of plan.mac) await ports.publishMac(mac);
  if (plan.windows) {
    await ports.putText(`${plan.windows.prefix}/latest.yml`, plan.windows.feed);
    await ports.putText(
      'releases/metadata-windows-x64.json',
      JSON.stringify(plan.windows.metadata, null, 2)
    );
  }
};
