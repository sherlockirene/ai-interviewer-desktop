/** 中文：发现旧版扁平数据缓存，只迁移与随包清单摘要匹配的文件。 */
import { basename, join } from 'node:path';
import type { LocalModelDescriptor } from 'shared/localModels/types';
import { hashModelFile, modelFileSize } from './modelFileDownload';
export const findLegacyModelFiles = async (
  /** 中文：当前受信模型清单。 */ model: LocalModelDescriptor,
  /** 中文：主进程掌握的旧缓存目录，不接受窗口传入。 */ roots: readonly string[]
): Promise<Readonly<Record<string, string>>> => {
  const found: Record<string, string> = {};
  for (const file of model.files) for (const root of roots) {
    const path = join(root, basename(file.relativePath));
    if (await modelFileSize(path) !== file.sizeBytes) continue;
    if (await hashModelFile(path) !== file.sha256) continue;
    found[file.relativePath] = path;
    break;
  }
  return found;
};
