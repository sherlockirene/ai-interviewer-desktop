/** 中文：命令行入口，只修改 pnpm dev 使用的隔离试用记录。 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  type DevSoftwareTrialMode,
  applyDevSoftwareTrialState,
  parseDevSoftwareTrialMode,
  resolveDevSoftwareTrialFilePath,
} from './softwareTrialDevControl';

/**
 * 中文：将当前桌面开发版本的试用状态写入隔离档案。
 * @param selectedMode 中文：要设置为有效或到期的状态。
 */
const main = async (selectedMode: DevSoftwareTrialMode): Promise<void> => {
  const projectRoot = dirname(dirname(fileURLToPath(import.meta.url)));
  const packageJson = JSON.parse(
    await readFile(join(projectRoot, 'package.json'), 'utf8')
  ) as { version: string };
  const filePath = resolveDevSoftwareTrialFilePath({
    platform: process.platform,
    homeDirectory: homedir(),
    environment: process.env,
  });
  const status = await applyDevSoftwareTrialState({
    mode: selectedMode,
    version: packageJson.version,
    storage: {
      read: async () => {
        try {
          return await readFile(filePath, 'utf8');
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
          throw error;
        }
      },
      write: async content => {
        await mkdir(dirname(filePath), { recursive: true });
        const temporaryPath = `${filePath}.${process.pid}.tmp`;
        await writeFile(temporaryPath, content, 'utf8');
        await rename(temporaryPath, filePath);
      },
    },
  });

  const stateLabel = status.isExpired ? '已到期' : '有效';
  process.stdout.write(
    `开发版 ${status.appVersion} 试用已设为${stateLabel}。\n数据文件：${filePath}\n请重新启动 pnpm dev 后验收；此命令只修改 ai-interviewer-dev 隔离档案。\n`
  );
};

const mode = parseDevSoftwareTrialMode(process.argv.slice(2));
if (!mode) {
  process.stderr.write('用法：pnpm trial:dev -- active|expired\n');
  process.exitCode = 1;
} else {
  void main(mode).catch(error => {
    process.stderr.write(
      `设置开发版试用状态失败：${error instanceof Error ? error.message : String(error)}\n`
    );
    process.exitCode = 1;
  });
}
