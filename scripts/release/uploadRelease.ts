// OSS 发布入口：先检查当前目标对象，冲突时不写 feed；凭据仅在上传主机读取。
import { statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { uploadOssArtifact } from './ossArtifactUpload';
import { assertGitHubTagReleaseContext } from './releaseContext';
import { resolveReleaseIdentity } from './releaseIdentity';
import {
  loadReleaseEnvironment,
  releaseFailure,
  runReleaseCommand,
} from './releaseRuntime';
import {
  type UploadTarget,
  assertCompleteReleaseUploadPlan,
  executeReleaseUpload,
  prepareReleaseUpload,
} from './releaseUploadPlan';

interface OssClient {
  head: (key: string) => Promise<{
    meta?: Record<string, string> | null;
  }>;
  put: (
    key: string,
    value: string | Buffer,
    options?: { meta: Record<string, string> }
  ) => Promise<unknown>;
  multipartUpload: (
    key: string,
    path: string,
    options: {
      parallel: number;
      partSize: number;
      meta: Record<string, string>;
    }
  ) => Promise<unknown>;
}

const isMissingOssObject = (error: unknown): boolean => {
  if (typeof error !== 'object' || error === null) return false;
  const value = error as {
    code?: unknown;
    status?: unknown;
    statusCode?: unknown;
  };
  return (
    value.code === 'NoSuchKey' ||
    value.status === 404 ||
    value.statusCode === 404
  );
};

const main = async () => {
  const target = process.argv[2];
  if (process.argv.length !== 3 || !['all', 'mac', 'windows'].includes(target))
    throw new Error('release_upload_target_invalid');
  const root = process.cwd();
  loadReleaseEnvironment(root);
  const identity = resolveReleaseIdentity(root);
  assertGitHubTagReleaseContext(
    identity.tag,
    process.env.GITHUB_REPOSITORY ?? ''
  );
  if (target !== 'all') throw new Error('release_all_platforms_required');
  const bucket = process.env.OSS_BUCKET ?? 'interviewer-oss-releases';
  const region = process.env.OSS_REGION ?? 'cn-hangzhou';
  const base = `https://${bucket}.oss-${region}.aliyuncs.com`;
  const plan = await prepareReleaseUpload(
    root,
    identity,
    target as UploadTarget,
    base
  );
  assertCompleteReleaseUploadPlan(plan);
  for (const item of plan.missing)
    process.stdout.write(`未找到当前版本的 ${item} 产物，已跳过。\n`);
  if (!plan.mac.length && !plan.windows) {
    process.stdout.write(
      `当前版本 ${identity.tag} 没有可上传产物，未连接 OSS，也未执行上传。\n`
    );
    return;
  }
  const { OSS_ACCESS_KEY_ID: key, OSS_ACCESS_KEY_SECRET: secret } = process.env;
  if (!key || !secret) throw new Error('release_oss_credentials_required');
  const OSS = createRequire(import.meta.url)('ali-oss') as new (
    options: object
  ) => OssClient;
  const client = new OSS({
    accessKeyId: key,
    accessKeySecret: secret,
    bucket,
    region: `oss-${region}`,
    secure: true,
    timeout: 300_000,
  });
  await executeReleaseUpload(plan, {
    inspectObject: async name => {
      try {
        const object = await client.head(name);
        return { exists: true, sha256: object.meta?.sha256 };
      } catch (error) {
        if (isMissingOssObject(error)) return { exists: false };
        throw error;
      }
    },
    putFile: async (name, path, sha256) => {
      await uploadOssArtifact(client, name, path, statSync(path).size, sha256);
    },
    putText: async (name, content) => {
      await client.put(name, Buffer.from(content));
    },
    publishMac: manifest =>
      runReleaseCommand(
        process.execPath,
        [join(root, 'scripts/upload-to-oss.mjs')],
        {
          ...process.env,
          RELEASE_ARCH: manifest.arch,
          RELEASE_ARTIFACTS_UPLOADED: '1',
          RELEASE_DIST_DIR: join(root, 'dist', manifest.directory),
        }
      ),
  });
  process.stdout.write(`当前版本 ${identity.tag} 上传流程已完成。\n`);
};
void main().catch(releaseFailure);
