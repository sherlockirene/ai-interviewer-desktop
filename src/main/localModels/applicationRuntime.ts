/** 中文：声明驱动校验应用依赖，运行时与打包校验共用，不加载模型或原生代码。 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { LocalModelRuntime } from '../../shared/localModels/types';
/** 中文：asar API 在 Windows 按反斜杠解析包内路径，macOS/Linux 使用正斜杠。 */
export const normalizeAsarEntryPath = (
  /** 中文：受信 package 内的相对文件路径。 */ file: string,
  /** 中文：允许测试明确验证 Windows 分隔符。 */ platform: NodeJS.Platform = process.platform
): string => file.split(/[\\/]+/).join(platform === 'win32' ? '\\' : '/');
/** 中文：运行库模板只替换受控平台名，不接收用户参数。 */
export const runtimeFileForTarget = (file: string, target: string): string => {
  const [platform, arch] = target.split('-');
  return file
    .split('{platform}')
    .join(platform === 'win' ? 'win32' : platform)
    .split('{arch}')
    .join(arch);
};
/** 中文：版本与所有必需文件均须匹配，文件读取端口分别指向应用或安装包。 */
export const verifyApplicationRuntime = (
  /** 中文：随包受信运行库描述。 */ runtime: LocalModelRuntime,
  /** 中文：固定构建/运行目标。 */ target: string,
  /** 中文：读取指定依赖的相对文件；不能回退到其他安装目录。 */ read: (
    packageName: string,
    file: string
  ) => Uint8Array
): void => {
  if (!runtime.targets.includes(target))
    throw new Error('local_model_platform_unsupported');
  for (const pkg of runtime.packages ?? []) {
    let metadata: { version?: string };
    try {
      metadata = JSON.parse(
        Buffer.from(read(pkg.name, 'package.json')).toString('utf8')
      );
    } catch {
      throw new Error('local_model_package_runtime_missing');
    }
    if (metadata.version !== pkg.version)
      throw new Error('local_model_package_version_invalid');
    for (const file of [
      ...pkg.requiredFiles,
      ...(pkg.requiredFilesByTarget?.[target] ?? []),
    ]) {
      const path = runtimeFileForTarget(file, target);
      if (path.includes('..') || path.startsWith('/') || path.includes('\\'))
        throw new Error('local_model_package_path_invalid');
      try {
        if (!read(pkg.name, path).length) throw new Error();
      } catch {
        throw new Error('local_model_package_runtime_missing');
      }
    }
  }
};
/** 中文：打包阶段只读取产物中的依赖；asar 解包文件优先，绝不解析开发目录。 */
export const readPackagedDependency = (
  resourcesRoot: string,
  packageName: string,
  file: string
): Uint8Array => {
  const relative = `node_modules/${packageName}/${file}`;
  for (const root of ['app.asar.unpacked', 'app', 'app.asar']) {
    const path = join(resourcesRoot, root, relative);
    if (existsSync(path)) return readFileSync(path);
  }
  try {
    // 中文：仅非 Electron 构建器需要 asar 解析工具；依赖字节仍只读交付目录。
    const asar = createRequire(join(process.cwd(), 'package.json'))(
      '@electron/asar'
    ) as {
      extractFile: (archive: string, file: string) => Buffer;
    };
    return asar.extractFile(
      join(resourcesRoot, 'app.asar'),
      normalizeAsarEntryPath(relative)
    );
  } catch {
    throw new Error('local_model_package_runtime_missing');
  }
};
/** 中文：开发和 Electron 已安装应用解析实际依赖，不执行重型初始化。 */
export const isApplicationRuntimeReady = (
  runtime: LocalModelRuntime,
  appRoot: string,
  target: string
): boolean => {
  try {
    const require = createRequire(join(appRoot, 'package.json'));
    verifyApplicationRuntime(runtime, target, (name, file) => {
      const root = dirname(require.resolve(`${name}/package.json`));
      const path = join(root, file);
      if (!statSync(path).isFile()) throw new Error();
      // 中文：只读取小型元数据，大型 WASM/原生库检查存在和长度即可；签名保证包内完整性。
      return file === 'package.json'
        ? readFileSync(path)
        : new Uint8Array(statSync(path).size > 0 ? 1 : 0);
    });
    return true;
  } catch {
    return false;
  }
};
