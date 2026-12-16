/** 中文：提供开发版试用状态控制及跨平台隔离数据路径解析。 */
import { posix, win32 } from 'node:path';
import type { SoftwareTrialStorage } from '../src/main/softwareTrial/softwareTrialStore';
import { SOFTWARE_TRIAL_DURATION_MS } from '../src/main/softwareTrial/softwareTrialStore';
import type { SoftwareTrialStatus } from '../src/shared/softwareTrial';

/** 中文：开发版试用状态控制命令支持的两种状态。 */
export type DevSoftwareTrialMode = 'active' | 'expired';

/**
 * 中文：解析 pnpm 传给脚本的状态参数，兼容可选的 `--` 分隔符。
 * @param args 中文：去掉 Node 可执行文件和脚本路径后的命令行参数。
 */
export const parseDevSoftwareTrialMode = (
  args: readonly string[]
): DevSoftwareTrialMode | null => {
  const hasSeparator = args[0] === '--';
  const expectedArgumentCount = hasSeparator ? 2 : 1;
  if (args.length !== expectedArgumentCount) return null;

  const value = hasSeparator ? args[1] : args[0];
  return value === 'active' || value === 'expired' ? value : null;
};

/** 中文：把当前开发版本的本机试用记录设为有效或到期。 */
export const applyDevSoftwareTrialState = async (input: {
  /** 中文：要设置的开发试用状态。 */
  mode: DevSoftwareTrialMode;
  /** 中文：当前桌面程序的版本号，只修改该版本对应的记录。 */
  version: string;
  /** 中文：隔离开发档案中的试用 JSON 存储。 */
  storage: SoftwareTrialStorage;
  /** 中文：可注入时钟，仅供确定性测试。 */
  now?: () => number;
}): Promise<SoftwareTrialStatus> => {
  const timestamp = (input.now ?? Date.now)();
  const raw = await input.storage.read();
  let document: Record<string, unknown> = {};
  if (raw) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (isRecord(parsed)) document = parsed;
    } catch {
      // 中文：损坏的开发试用记录无法保留，重建当前试用字段以便继续验收。
    }
  }
  const existingVersions = isRecord(document.versions) ? document.versions : {};
  const startedAt =
    input.mode === 'active'
      ? timestamp
      : timestamp - SOFTWARE_TRIAL_DURATION_MS - 1;
  const expiresAt = startedAt + SOFTWARE_TRIAL_DURATION_MS;
  const record = { startedAt, expiresAt, lastSeenAt: timestamp };
  const nextDocument = {
    ...document,
    versions: { ...existingVersions, [input.version]: record },
  };
  await input.storage.write(JSON.stringify(nextDocument));

  return {
    appVersion: input.version,
    startedAt,
    expiresAt,
    remainingMs: Math.max(0, expiresAt - timestamp),
    isExpired: timestamp >= expiresAt,
  };
};

/** 中文：定位 Electron 开发档案的试用 JSON，避免接触已安装正式版数据。 */
export const resolveDevSoftwareTrialFilePath = (input: {
  /** 中文：运行控制命令的操作系统平台。 */
  platform: NodeJS.Platform;
  /** 中文：当前用户主目录。 */
  homeDirectory: string;
  /** 中文：用于解析各平台 Electron appData 路径的环境变量。 */
  environment: Record<string, string | undefined>;
}): string => {
  const pathApi = input.platform === 'win32' ? win32 : posix;
  const appDataDirectory =
    input.platform === 'darwin'
      ? pathApi.join(input.homeDirectory, 'Library', 'Application Support')
      : input.platform === 'win32'
        ? (nonEmpty(input.environment.APPDATA) ??
          pathApi.join(input.homeDirectory, 'AppData', 'Roaming'))
        : (nonEmpty(input.environment.XDG_CONFIG_HOME) ??
          pathApi.join(input.homeDirectory, '.config'));

  return pathApi.join(
    appDataDirectory,
    'ai-interviewer-dev',
    'software-trial.json'
  );
};

/** 中文：判断 JSON 值是否为非数组对象。 */
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** 中文：把空白环境变量转换为 null，供路径回退逻辑使用。 */
const nonEmpty = (value: string | undefined): string | null =>
  value?.trim() ? value.trim() : null;
