/** 中文：签名前裁剪生成依赖中的其他平台二进制，模型数据仍按需下载。 */
import { readdir, realpath, rm } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
/** 中文：调用者必须传生成应用目录，拒绝落在目录外的开发依赖链接。 */
export const pruneLocalOcrRuntime = async (
  /** 中文：生成的应用目录。 */ appDirectory: string,
  /** 中文：本次签名目标。 */ target: string
): Promise<void> => {
  const root = await realpath(resolve(appDirectory));
  const pkg = await realpath(join(root, 'node_modules/onnxruntime-node'));
  if (relative(root, pkg).startsWith('..'))
    throw new Error('local_model_runtime_prune_path_invalid');
  const [os, arch] = target.split('-');
  const platform = os === 'win' ? 'win32' : os;
  const binaries = join(pkg, 'bin/napi-v6');
  for (const entry of await readdir(binaries)) {
    if (entry !== platform) {
      await rm(join(binaries, entry), { recursive: true, force: true });
      continue;
    }
    for (const candidate of await readdir(join(binaries, entry)))
      if (candidate !== arch)
        await rm(join(binaries, entry, candidate), {
          recursive: true,
          force: true,
        });
  }
};
