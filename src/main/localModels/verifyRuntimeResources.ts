/** 中文：安装包只交付运行库及受信模型清单，打包后再次校验避免遗漏或误带大模型。 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { LOCAL_MODEL_CATALOG } from '../../shared/localModels/catalog';
import type { LocalModelDescriptor } from '../../shared/localModels/types';
import {
  readPackagedDependency,
  verifyApplicationRuntime,
} from './applicationRuntime';
/** 中文：构建阶段和显式包内诊断复用，不触发模型下载或推理。 */
export const verifyLocalModelRuntimeResources = (
  resourcesRoot: string,
  target: string,
  /** 中文：组合根提供的受信模型声明，测试可注入扩展能力。 */
  catalog: readonly LocalModelDescriptor[] = LOCAL_MODEL_CATALOG.filter(model =>
    model.runtime.targets.includes(target)
  ),
  /** 中文：开发目录允许保留旧模型，安装包校验始终拒绝附带模型。 */
  options: { allowDevelopmentModels?: boolean } = {}
): void => {
  for (const model of catalog) {
    if (!model.runtime.targets.includes(target))
      throw new Error('local_model_platform_unsupported');
    if (model.runtime.packages) {
      verifyApplicationRuntime(model.runtime, target, (name, file) =>
        readPackagedDependency(resourcesRoot, name, file)
      );
      continue;
    }
    const root = resolve(resourcesRoot, model.runtime.directory);
    if (relative(resolve(resourcesRoot), root).startsWith('..'))
      throw new Error('local_model_package_path_invalid');
    const manifest = JSON.parse(
      readFileSync(join(root, 'manifest.json'), 'utf8')
    ) as {
      target: string;
      modelVersion: string;
      runtimeVersion: string;
      files: { relativePath: string; sizeBytes: number; sha256: string }[];
    };
    if (
      manifest.target !== target ||
      manifest.modelVersion !== model.version ||
      manifest.runtimeVersion !== model.runtime.version
    )
      throw new Error('local_model_package_version_invalid');
    if (!options.allowDevelopmentModels && existsSync(join(root, 'models')))
      throw new Error('local_model_package_contains_models');
    const models = manifest.files.filter(file =>
      file.relativePath.startsWith('models/')
    );
    if (
      JSON.stringify(
        models.map(({ relativePath, sizeBytes, sha256 }) => ({
          relativePath,
          sizeBytes,
          sha256,
        }))
      ) !==
      JSON.stringify(
        model.files.map(({ relativePath, sizeBytes, sha256 }) => ({
          relativePath,
          sizeBytes,
          sha256,
        }))
      )
    )
      throw new Error('local_model_package_catalog_invalid');
    const runtime = manifest.files.filter(file =>
      file.relativePath.startsWith('runtime/')
    );
    if (
      model.runtime.requiredFiles.some(
        required => !runtime.some(file => file.relativePath === required)
      )
    )
      throw new Error('local_model_package_runtime_missing');
    for (const file of runtime) {
      const path = resolve(root, file.relativePath);
      if (
        relative(resolve(root), path).startsWith('..') ||
        file.relativePath.includes('\\')
      )
        throw new Error('local_model_package_path_invalid');
      if (
        statSync(path).size !== file.sizeBytes ||
        createHash('sha256').update(readFileSync(path)).digest('hex') !==
          file.sha256
      )
        throw new Error('local_model_package_integrity_failed');
    }
  }
};
