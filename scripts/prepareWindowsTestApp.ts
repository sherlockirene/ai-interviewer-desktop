// 为生成的应用目录准备补丁和生产锁文件，Mac/Windows共用且不修改根目录。
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { parse, stringify } from 'yaml';

/** 与生成后的生产 manifest 对齐，同时保留所有已锁定版本和补丁摘要。 */
export const prepareWindowsTestApp = async (input: {
  projectRoot: string;
  appDirectory: string;
}): Promise<void> => {
  const root = resolve(input.projectRoot);
  const app = resolve(input.appDirectory);
  const manifest = JSON.parse(
    await readFile(resolve(app, 'package.json'), 'utf8')
  ) as {
    pnpm?: { patchedDependencies?: Record<string, string> };
  };
  for (const relative of Object.values(
    manifest.pnpm?.patchedDependencies ?? {}
  )) {
    const source = resolve(root, relative);
    const destination = resolve(app, relative);
    if (
      !source.startsWith(`${root}${sep}`) ||
      !destination.startsWith(`${app}${sep}`)
    ) {
      throw new Error('production_patch_path_invalid');
    }
    await mkdir(dirname(destination), { recursive: true });
    await copyFile(source, destination);
  }
  const lock = parse(
    await readFile(resolve(root, 'pnpm-lock.yaml'), 'utf8')
  ) as {
    importers: Record<string, { devDependencies?: unknown }>;
  };
  if (!lock.importers?.['.'])
    throw new Error('production_lock_importer_missing');
  lock.importers['.'].devDependencies = undefined;
  await writeFile(resolve(app, 'pnpm-lock.yaml'), stringify(lock), 'utf8');
};
