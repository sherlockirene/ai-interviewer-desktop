/** 中文：复用现有OSS发布凭据上传受信模型数据，不修改应用feed或发布应用。 */
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  hashModelFile,
  modelFileSize,
} from '../../src/main/localModels/modelFileDownload';
import {
  LOCAL_MODEL_CATALOG,
  LOCAL_MODEL_OSS_BASE,
} from '../../src/shared/localModels/catalog';
import { loadReleaseEnvironment } from '../release/releaseRuntime';
import { type LocalModelUploadObject, uploadModelObjects } from './modelUpload';
/** 中文：上传所有本机已验证模型，按摘要去重；缺文件时在任何远端写入前失败。 */
export const uploadLocalModels = async () => {
  const root = process.cwd();
  loadReleaseEnvironment(root);
  const bucket = process.env.OSS_BUCKET ?? 'interviewer-oss-releases';
  const region = process.env.OSS_REGION ?? 'cn-hangzhou';
  const base = `https://${bucket}.oss-${region}.aliyuncs.com/local-models/v1`;
  if (base !== LOCAL_MODEL_OSS_BASE)
    throw new Error('local_model_oss_catalog_mismatch');
  const key = process.env.OSS_ACCESS_KEY_ID;
  const secret = process.env.OSS_ACCESS_KEY_SECRET;
  if (!key || !secret) throw new Error('local_model_oss_credentials_required');
  const files = new Map<string, LocalModelUploadObject>();
  for (const model of LOCAL_MODEL_CATALOG)
    for (const file of model.files) {
      const path = join(
        root,
        `resources/${model.runtime.directory}`,
        file.relativePath
      );
      if (
        (await modelFileSize(path)) !== file.sizeBytes ||
        (await hashModelFile(path)) !== file.sha256
      )
        throw new Error('local_model_upload_source_invalid');
      files.set(file.sha256, {
        key: `local-models/v1/files/${file.sha256}`,
        path,
        sha256: file.sha256,
      });
    }
  const OSS = createRequire(import.meta.url)('ali-oss') as new (
    options: object
  ) => {
    head: (key: string) => Promise<{ meta?: Record<string, string> }>;
    put: (key: string, file: string, options: object) => Promise<unknown>;
  };
  const client = new OSS({
    bucket,
    region: `oss-${region}`,
    accessKeyId: key,
    accessKeySecret: secret,
    timeout: 300000,
  });
  let uploaded = 0;
  await uploadModelObjects([...files.values()], {
    head: async file => {
      try {
        const result = await client.head(file.key);
        return { sha256: result.meta?.sha256 };
      } catch (error) {
        if ((error as { status?: number }).status === 404) return null;
        throw new Error('local_model_oss_read_failed');
      }
    },
    put: async file => {
      await client.put(file.key, file.path, {
        meta: { sha256: file.sha256 },
        headers: {
          'x-oss-object-acl': 'public-read',
          'Cache-Control': 'public, max-age=31536000, immutable',
          'x-oss-forbid-overwrite': 'true',
        },
      });
      uploaded++;
      process.stdout.write(
        `[local-models] uploaded ${uploaded}/${files.size}\n`
      );
    },
  });
  // 中文：确认新对象公开可读，仅读取小范围字节，完整摘要由客户端部署前再次验证。
  for (const model of LOCAL_MODEL_CATALOG) {
    const file = model.files[0];
    const response = await fetch(`${base}/files/${file.sha256}`, {
      headers: { Range: 'bytes=0-15' },
      redirect: 'error',
    });
    if (response.status !== 206 && response.status !== 200)
      throw new Error('local_model_oss_public_read_failed');
    await response.body?.cancel();
  }
  process.stdout.write(
    `[local-models] ${files.size} immutable objects verified; ${uploaded} uploaded; no application release published\n`
  );
};
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  void uploadLocalModels().catch(error => {
    process.stderr.write(
      error instanceof Error && /^local_model_[a-z_]+$/.test(error.message)
        ? `${error.message}\n`
        : 'local_model_upload_failed\n'
    );
    process.exitCode = 1;
  });
