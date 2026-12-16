import os from 'node:os';
import path from 'node:path';

/** 中文：只允许显式端到端测试覆盖录音目录，日常录音仍使用原有路径。 */
export type RecordingsDirectoryOptions = {
  /** 中文：应用运行平台。 */
  platform: NodeJS.Platform;
  /** 中文：当前用户主目录。 */
  home: string;
  /** 中文：测试模式及其专用目录配置。 */
  env: NodeJS.ProcessEnv;
};

/** 中文：统一对方及己方录音的持久化目录。 */
export const resolveRecordingsDirectory = ({
  platform,
  home,
  env,
}: RecordingsDirectoryOptions): string => {
  const override = env.E2E_TEST === 'true' ? env.E2E_RECORDINGS_DIR : undefined;
  if (override) {
    if (!path.isAbsolute(override))
      throw new Error('e2e_recordings_directory_not_absolute');
    return path.resolve(override);
  }
  return platform === 'darwin'
    ? path.join(
        home,
        'Library',
        'Application Support',
        'ai-interviewer',
        'recordings'
      )
    : path.join(home, '.ai-interviewer', 'recordings');
};

/** 中文：从当前进程环境读取录音目录，不缓存以便启动时验证配置。 */
export const getRecordingsDirectory = (): string =>
  resolveRecordingsDirectory({
    platform: process.platform,
    home: os.homedir(),
    env: process.env,
  });
