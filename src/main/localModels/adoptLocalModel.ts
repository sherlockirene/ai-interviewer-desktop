/** 中文：升级时复用旧安装/开发目录的模型数据，不迁移可执行运行库。 */
import { cp, mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { LocalModelDescriptor } from 'shared/localModels/types';
import { hashModelFile, modelFileSize } from './modelFileDownload';
/** 中文：只导入与受信清单完全一致的数据；失败不影响用户稍后选择下载。 */
export const adoptLocalModel = async (
  /** 中文：目标资源的固定摘要与版本声明。 */
  model: LocalModelDescriptor,
  /** 中文：已有层级资源目录，非 Renderer 输入。 */
  source: string | undefined,
  /** 中文：管理器拥有的目标部署目录。 */
  destination: string,
  /** 中文：旧版扁平缓存的受信文件映射；每个文件仍须精确校验。 */
  legacyFiles?: Readonly<Record<string, string>>
): Promise<boolean> => {
  if (!source && !legacyFiles) return false;
  const sourcePath = (relativePath: string) =>
    legacyFiles?.[relativePath] ?? (source ? join(source, relativePath) : '');
  for (const file of model.files)
    if ((await modelFileSize(sourcePath(file.relativePath))) !== file.sizeBytes)
      return false;
  for (const file of model.files)
    if ((await hashModelFile(sourcePath(file.relativePath))) !== file.sha256)
      return false;
  const staging = `${destination}.migrate`;
  try {
    await rm(staging, { recursive: true, force: true });
    for (const file of model.files) {
      const target = join(staging, file.relativePath);
      await mkdir(dirname(target), { recursive: true });
      await cp(sourcePath(file.relativePath), target);
    }
    await writeFile(
      join(staging, 'deployment.json'),
      JSON.stringify({ version: model.version })
    );
    await mkdir(dirname(destination), { recursive: true });
    await rm(destination, { recursive: true, force: true });
    await rename(staging, destination);
    return true;
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
};
