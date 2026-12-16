import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

import type { SherpaOnnxRuntimePort } from 'shared/stt/sherpaOnnxRuntime';
import { createSherpaOnnxSttService } from './SherpaOnnxSttService';
import type {
  SherpaOnnxResolvedResources,
  SherpaOnnxResourceFileSystem,
  SherpaOnnxResourceManifest,
  SherpaOnnxTarget,
} from './sherpaOnnxResource';
import {
  SherpaOnnxResourceError,
  resolveSherpaOnnxResources,
  toSherpaOnnxTarget,
} from './sherpaOnnxResource';
import { createSherpaOnnxRuntime } from './sherpaOnnxRuntime';
import type { SherpaOnnxRuntimeModule } from './sherpaOnnxRuntime';

/** 中文：生产包中本地模型资源的固定目录名。 */
export const SHERPA_ONNX_RESOURCE_DIRECTORY = 'local-stt';

/** 中文：打包本地模型服务时可注入的依赖，测试不加载真实 WASM。 */
export type CreatePackagedSherpaOnnxSttServiceOptions = Readonly<{
  /** 中文：随包运行库及受信清单目录，与模型路径分开。 */
  runtimeRoot?: string;
  /** 中文：随包 local-stt 资源的绝对根目录。 */
  resourcesRoot: string;
  /** 中文：测试可直接注入已固定的资源清单，生产从资源目录读取。 */
  manifest?: SherpaOnnxResourceManifest;
  /** 中文：测试可注入资源文件系统探针，生产使用真实文件系统。 */
  fileSystem?: SherpaOnnxResourceFileSystem;
  /** 中文：测试可固定目标平台，生产根据当前 Electron 进程推导。 */
  target?: SherpaOnnxTarget;
  /** 中文：测试可注入本地运行时模块，生产从随包 runtime 加载。 */
  runtimeModule?: SherpaOnnxRuntimeModule;
}>;

const require = createRequire(import.meta.url);

/** 中文：从随包 runtime 目录加载 sherpa-onnx；只在首次 STT Start 时调用。 */
const loadSherpaOnnxRuntimeModule = (
  /** 中文：manifest 已校验的 runtime 入口绝对路径。 */
  runtimePath: string
): SherpaOnnxRuntimeModule => {
  const runtimeModule = require(
    runtimePath
  ) as Partial<SherpaOnnxRuntimeModule>;
  if (typeof runtimeModule.createOnlineRecognizer !== 'function') {
    throw new Error('local_stt_runtime_export_missing');
  }
  return runtimeModule as SherpaOnnxRuntimeModule;
};

const readResourceManifest = (
  /** 中文：本地模型资源清单所在的资源根目录。 */
  resourcesRoot: string
): SherpaOnnxResourceManifest => {
  const manifestPath = join(resourcesRoot, 'manifest.json');
  try {
    return JSON.parse(
      readFileSync(manifestPath, 'utf8')
    ) as SherpaOnnxResourceManifest;
  } catch {
    throw new SherpaOnnxResourceError(
      'local_stt_resource_missing',
      `Local STT resource manifest is unavailable: ${manifestPath}`,
      manifestPath
    );
  }
};

/** 中文：计算应用运行时应使用的本地模型资源目录。 */
export const resolveSherpaOnnxResourcesRoot = (input: {
  /** 中文：Electron 是否已经运行在生产安装包中。 */
  isPackaged: boolean;
  /** 中文：Electron 生产包的 resources 绝对目录。 */
  resourcesPath: string;
  /** 中文：开发环境的项目工作目录。 */
  developmentRoot: string;
}): string =>
  resolve(
    input.isPackaged
      ? join(input.resourcesPath, SHERPA_ONNX_RESOURCE_DIRECTORY)
      : join(input.developmentRoot, 'resources', SHERPA_ONNX_RESOURCE_DIRECTORY)
  );

/**
 * 中文：创建随包本地模型服务。
 *
 * 资源清单和模型只在 service.start 时解析，运行时模块也只在第一次真正
 * 创建模型流时加载，避免应用启动和空闲页面承担模型初始化成本。
 */
export const createPackagedSherpaOnnxSttService = (
  /** 中文：本次主进程本地模型服务的资源和运行时依赖。 */
  options: CreatePackagedSherpaOnnxSttServiceOptions
) => {
  const resourcesRoot = resolve(options.resourcesRoot);
  const runtimeRoot = options.runtimeRoot;
  const target = options.target;
  const manifest = options.manifest;
  /** 中文：当前主进程生命周期内成功校验过的资源快照，避免重复哈希模型。 */
  let resolvedResources: SherpaOnnxResolvedResources | null = null;
  let runtime: SherpaOnnxRuntimePort | null = null;

  const getRuntime = (runtimePath: string): SherpaOnnxRuntimePort => {
    if (!runtime) {
      runtime = createSherpaOnnxRuntime({
        /** 中文：真实包懒加载 sherpa-onnx，测试使用注入模块。 */
        module:
          options.runtimeModule ?? loadSherpaOnnxRuntimeModule(runtimePath),
      });
    }
    return runtime;
  };

  let runtimePathForRuntime: string | null = null;
  const runtimePort: SherpaOnnxRuntimePort = {
    open: input => {
      if (!input.resources) {
        throw new Error('local_stt_resources_required_in_main_process');
      }
      if (
        runtimePathForRuntime &&
        runtimePathForRuntime !== input.resources.runtimePath
      ) {
        throw new Error('local_stt_runtime_path_changed_after_start');
      }
      runtimePathForRuntime = input.resources.runtimePath;
      return getRuntime(input.resources.runtimePath).open(input);
    },
  };

  return createSherpaOnnxSttService({
    /** 中文：首次会话启动时读取并校验随包资源。 */
    resolveResources: () => {
      if (!resolvedResources) {
        resolvedResources = resolveSherpaOnnxResources({
          resourcesRoot,
          runtimeRoot,
          manifest:
            manifest ?? readResourceManifest(runtimeRoot ?? resourcesRoot),
          fileSystem: options.fileSystem,
          target: target ?? toSherpaOnnxTarget(process.platform, process.arch),
        });
      }
      return resolvedResources;
    },
    /** 中文：首次会话启动时才加载实际模型运行时。 */
    runtime: runtimePort,
  });
};
