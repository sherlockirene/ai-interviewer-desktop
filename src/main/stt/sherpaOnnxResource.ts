import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { relative, resolve } from 'node:path';

/** 中文：当前版本随包发布的 sherpa-onnx 资源目标。 */
export type SherpaOnnxTarget = 'darwin-arm64' | 'darwin-x64' | 'win-x64';

/** 中文：本地模型资源文件的用途分类。 */
export type SherpaOnnxResourceFileKind = 'runtime' | 'model';

/** 中文：单个随包文件的相对路径和完整性校验信息。 */
export type SherpaOnnxResourceFile = Readonly<{
  /** 中文：该文件属于运行时还是模型。 */
  kind: SherpaOnnxResourceFileKind;
  /** 中文：相对于 local-stt 资源根目录的文件路径。 */
  relativePath: string;
  /** 中文：文件内容的 SHA-256 摘要。 */
  sha256: string;
  /** 中文：文件的预期字节数。 */
  sizeBytes: number;
}>;

/** 中文：一个可被设置和 Provider Registry 引用的本地模型资源清单。 */
export type SherpaOnnxResourceManifest = Readonly<{
  /** 中文：本地 Provider 的稳定标识。 */
  providerId: 'local-sherpa-onnx';
  /** 中文：本地模型服务的稳定标识。 */
  serviceId: 'streaming-zipformer-zh-int8';
  /** 中文：该清单适用的桌面平台和架构目标。 */
  target: SherpaOnnxTarget;
  /** 中文：随包运行时的版本。 */
  runtimeVersion: string;
  /** 中文：随包模型的版本。 */
  modelVersion: string;
  /** 中文：运行时入口相对资源根目录的路径。 */
  runtimeRelativePath: string;
  /** 中文：模型目录相对资源根目录的路径。 */
  modelRelativePath: string;
  /** 中文：运行时和模型目录内需要校验的全部文件。 */
  files: readonly SherpaOnnxResourceFile[];
}>;

/** 中文：资源校验失败时供上层稳定判断的错误分类。 */
export type SherpaOnnxResourceErrorCode =
  | 'local_stt_platform_unsupported'
  | 'local_stt_resource_platform_mismatch'
  | 'local_stt_resource_missing'
  | 'local_stt_resource_size_mismatch'
  | 'local_stt_resource_checksum_mismatch'
  | 'local_stt_resource_path_invalid';

/** 中文：本地模型资源不可用的稳定错误类型。 */
export class SherpaOnnxResourceError extends Error {
  /** 中文：资源错误的稳定分类，调用方不得依赖错误文案分支。 */
  public readonly code: SherpaOnnxResourceErrorCode;
  /** 中文：发生错误的资源绝对路径，没有路径时为空。 */
  public readonly resourcePath?: string;

  constructor(
    /** 中文：本次资源校验失败的稳定分类。 */
    code: SherpaOnnxResourceErrorCode,
    /** 中文：供日志和诊断使用的人类可读信息。 */
    message: string,
    /** 中文：发生错误的资源路径。 */
    resourcePath?: string
  ) {
    super(message);
    this.name = 'SherpaOnnxResourceError';
    this.code = code;
    this.resourcePath = resourcePath;
  }
}

/** 中文：资源解析所需的最小文件系统探针，测试可注入内存替身。 */
export type SherpaOnnxResourceFileSystem = Readonly<{
  /** 中文：判断资源路径是否存在。 */
  exists: (absolutePath: string) => boolean;
  /** 中文：读取资源文件的字节数。 */
  statSize: (absolutePath: string) => number;
  /** 中文：计算资源文件的 SHA-256 摘要。 */
  sha256: (absolutePath: string) => string;
}>;

/** 中文：解析完成后交给本地 Adapter 的资源绝对路径集合。 */
export type SherpaOnnxResolvedResources = Readonly<{
  /** 中文：已经通过校验的原始清单。 */
  manifest: SherpaOnnxResourceManifest;
  /** 中文：local-stt 资源根目录。 */
  resourcesRoot: string;
  /** 中文：本地运行时入口绝对路径。 */
  runtimePath: string;
  /** 中文：模型目录绝对路径。 */
  modelPath: string;
  /** 中文：所有通过校验的资源文件绝对路径。 */
  files: readonly string[];
}>;

const defaultFileSystem: SherpaOnnxResourceFileSystem = {
  exists: absolutePath => existsSync(absolutePath),
  statSize: absolutePath => statSync(absolutePath).size,
  sha256: absolutePath =>
    createHash('sha256').update(readFileSync(absolutePath)).digest('hex'),
};

/**
 * 中文：把 Node 平台和架构转换成随包资源使用的稳定目标名。
 *
 * 不支持的平台在这里失败，避免 Adapter 启动后才得到含糊的原生错误。
 */
export const toSherpaOnnxTarget = (
  /** 中文：Node 返回的运行平台。 */
  platform: NodeJS.Platform,
  /** 中文：Node 返回的运行架构。 */
  arch: NodeJS.Architecture
): SherpaOnnxTarget => {
  if (platform === 'darwin' && arch === 'arm64') return 'darwin-arm64';
  if (platform === 'darwin' && arch === 'x64') return 'darwin-x64';
  if (platform === 'win32' && arch === 'x64') return 'win-x64';
  throw new SherpaOnnxResourceError(
    'local_stt_platform_unsupported',
    `Unsupported local STT platform: ${platform}/${arch}`
  );
};

const resolveContainedPath = (
  /** 中文：资源根目录的绝对路径。 */
  resourcesRoot: string,
  /** 中文：清单中声明的相对资源路径。 */
  relativePath: string
): string => {
  const absolutePath = resolve(resourcesRoot, relativePath);
  const escapedRoot = relative(resourcesRoot, absolutePath).startsWith('..');
  if (!relativePath || escapedRoot || absolutePath === resourcesRoot) {
    throw new SherpaOnnxResourceError(
      'local_stt_resource_path_invalid',
      `Local STT resource path is invalid: ${relativePath}`,
      absolutePath
    );
  }
  return absolutePath;
};

/**
 * 中文：解析并校验本地模型资源；通过后才允许 Adapter 启动。
 */
export const resolveSherpaOnnxResources = (input: {
  /** 中文：平台运行库位于签名包内，与持久模型目录分开。 */
  runtimeRoot?: string;
  /** 中文：应用管理的 local-stt 资源根目录。 */
  resourcesRoot: string;
  /** 中文：当前选择的本地模型资源清单。 */
  manifest: SherpaOnnxResourceManifest;
  /** 中文：当前运行时文件系统探针，默认使用真实文件系统。 */
  fileSystem?: SherpaOnnxResourceFileSystem;
  /** 中文：当前 Node 平台，用于校验清单目标；缺失时不重复探测。 */
  target?: SherpaOnnxTarget;
}): SherpaOnnxResolvedResources => {
  const fileSystem = input.fileSystem ?? defaultFileSystem;
  const resourcesRoot = resolve(input.resourcesRoot);
  const runtimePath = resolveContainedPath(
    input.runtimeRoot ?? resourcesRoot,
    input.manifest.runtimeRelativePath
  );
  const modelPath = resolveContainedPath(
    resourcesRoot,
    input.manifest.modelRelativePath
  );

  if (input.target && input.manifest.target !== input.target) {
    throw new SherpaOnnxResourceError(
      'local_stt_resource_platform_mismatch',
      `Local STT resource target mismatch: ${input.manifest.target}/${input.target}`
    );
  }

  for (const file of input.manifest.files) {
    const absolutePath = resolveContainedPath(
      file.kind === 'runtime'
        ? (input.runtimeRoot ?? resourcesRoot)
        : resourcesRoot,
      file.relativePath
    );
    if (!fileSystem.exists(absolutePath)) {
      throw new SherpaOnnxResourceError(
        'local_stt_resource_missing',
        `Local STT resource is missing: ${file.relativePath}`,
        absolutePath
      );
    }
    if (fileSystem.statSize(absolutePath) !== file.sizeBytes) {
      throw new SherpaOnnxResourceError(
        'local_stt_resource_size_mismatch',
        `Local STT resource size mismatch: ${file.relativePath}`,
        absolutePath
      );
    }
    if (fileSystem.sha256(absolutePath) !== file.sha256) {
      throw new SherpaOnnxResourceError(
        'local_stt_resource_checksum_mismatch',
        `Local STT resource checksum mismatch: ${file.relativePath}`,
        absolutePath
      );
    }
  }

  if (!fileSystem.exists(runtimePath)) {
    throw new SherpaOnnxResourceError(
      'local_stt_resource_missing',
      'Local STT runtime is missing',
      runtimePath
    );
  }
  if (!fileSystem.exists(modelPath)) {
    throw new SherpaOnnxResourceError(
      'local_stt_resource_missing',
      'Local STT model directory is missing',
      modelPath
    );
  }

  return {
    manifest: input.manifest,
    resourcesRoot,
    runtimePath,
    modelPath,
    files: input.manifest.files.map(file =>
      resolveContainedPath(
        file.kind === 'runtime'
          ? (input.runtimeRoot ?? resourcesRoot)
          : resourcesRoot,
        file.relativePath
      )
    ),
  };
};
