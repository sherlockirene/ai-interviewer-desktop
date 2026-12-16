/** 中文：校验安装包内的 TTS 清单和全部资源后才允许加载 native 模型。 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import {
  LOCAL_TTS_MODEL_VERSION,
  LOCAL_TTS_PROVIDER_ID,
  LOCAL_TTS_REQUIRED_FILES,
  LOCAL_TTS_RUNTIME_VERSION,
  LOCAL_TTS_SERVICE_ID,
} from 'shared/tts/localTtsResources';

type ResourceFile = { relativePath: string; sha256: string; sizeBytes: number };
/** 中文：随包生成的完整性清单，不接受 Renderer 提供路径或模型。 */
export type LocalTtsManifest = {
  providerId: string;
  serviceId: string;
  target: string;
  runtimeVersion: string;
  modelVersion: string;
  files: ResourceFile[];
};
/** 中文：测试可注入确定性的探针，实际校验发生于独立模型进程。 */
export type LocalTtsResourceFileSystem = {
  exists: (path: string) => boolean;
  size: (path: string) => number;
  hash: (path: string) => string;
};
const fileSystem: LocalTtsResourceFileSystem = {
  exists: existsSync,
  size: path => statSync(path).size,
  hash: path => createHash('sha256').update(readFileSync(path)).digest('hex'),
};

/** 中文：目标平台与归档版本不匹配时稳定失败，避免加载错误 ABI 的 native addon。 */
type ResourceOptions = {
  /** 中文：可执行运行库固定从签名包根目录加载，模型根目录独立持久化。 */
  runtimeRoot?: string;
  resourcesRoot: string;
  target: string;
  manifest: unknown;
  fileSystem?: LocalTtsResourceFileSystem;
};
const resolveResources = (
  input: ResourceOptions,
  verifyChecksum: boolean
): { runtimePath: string; modelPath: string } => {
  const manifest = input.manifest as Partial<LocalTtsManifest> | null;
  if (
    !manifest ||
    manifest.providerId !== LOCAL_TTS_PROVIDER_ID ||
    manifest.serviceId !== LOCAL_TTS_SERVICE_ID ||
    manifest.runtimeVersion !== LOCAL_TTS_RUNTIME_VERSION ||
    manifest.modelVersion !== LOCAL_TTS_MODEL_VERSION ||
    !['darwin-arm64', 'darwin-x64', 'win-x64'].includes(input.target) ||
    manifest.target !== input.target ||
    !Array.isArray(manifest.files)
  )
    throw new Error('tts_local_manifest_invalid');
  const paths = new Set(manifest.files.map(file => file?.relativePath));
  if (
    LOCAL_TTS_REQUIRED_FILES.some(path => !paths.has(path)) ||
    ![...paths].some(
      path => typeof path === 'string' && path.startsWith('models/kokoro/dict/')
    ) ||
    ![...paths].some(
      path =>
        typeof path === 'string' &&
        path.startsWith('models/kokoro/espeak-ng-data/')
    ) ||
    paths.size !== manifest.files.length
  ) {
    throw new Error('tts_local_resource_missing');
  }
  const fs = input.fileSystem ?? fileSystem;
  for (const file of manifest.files) {
    if (
      typeof file.relativePath !== 'string' ||
      isAbsolute(file.relativePath) ||
      !/^[a-f0-9]{64}$/.test(file.sha256) ||
      !Number.isSafeInteger(file.sizeBytes) ||
      file.sizeBytes <= 0
    ) {
      throw new Error('tts_local_manifest_invalid');
    }
    const root = file.relativePath.startsWith('runtime/')
      ? (input.runtimeRoot ?? input.resourcesRoot)
      : input.resourcesRoot;
    const path = resolve(root, file.relativePath);
    const difference = relative(resolve(root), path);
    if (!difference || difference.startsWith('..') || isAbsolute(difference)) {
      throw new Error('tts_local_resource_path_invalid');
    }
    if (!fs.exists(path)) throw new Error('tts_local_resource_missing');
    if (
      fs.size(path) !== file.sizeBytes ||
      (verifyChecksum && fs.hash(path) !== file.sha256)
    ) {
      throw new Error('tts_local_resource_integrity_failed');
    }
  }
  return {
    runtimePath: resolve(
      input.runtimeRoot ?? input.resourcesRoot,
      'runtime/sherpa-onnx.js'
    ),
    modelPath: resolve(input.resourcesRoot, 'models/kokoro'),
  };
};

/** 中文：完整性校验只在独立推理进程调用，读取模型前默认逐文件计算摘要。 */
export const resolveLocalTtsResources = (input: ResourceOptions) =>
  resolveResources(input, true);
/** 中文：设置页探针只检查版本、文件存在与大小；完整摘要留给真实加载边界。 */
export const probeLocalTtsResources = (
  input: ResourceOptions
): import('shared/tts/ipc').LocalTtsStatus => {
  try {
    resolveResources(input, false);
    return { ready: true };
  } catch (error) {
    return {
      ready: false,
      reason:
        error instanceof Error && /^tts_[a-z0-9_]+$/.test(error.message)
          ? error.message
          : 'tts_local_resource_missing',
    };
  }
};
/** 中文：应用配置提供根目录，Renderer 无权选择任意本地文件。 */
export const readLocalTtsStatus = (
  resourcesRoot: string,
  runtimeRoot?: string
): import('shared/tts/ipc').LocalTtsStatus => {
  try {
    const manifest = JSON.parse(
      readFileSync(join(runtimeRoot ?? resourcesRoot, 'manifest.json'), 'utf8')
    );
    return probeLocalTtsResources({
      resourcesRoot,
      runtimeRoot,
      target: `${process.platform === 'win32' ? 'win' : process.platform}-${process.arch}`,
      manifest,
    });
  } catch {
    return { ready: false, reason: 'tts_local_resource_missing' };
  }
};
