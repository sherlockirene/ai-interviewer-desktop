// 构建器拥有临时 profile：等待 Electron 退出后再清理 Windows 文件锁。
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WINDOWS_RELEASE_APP_NAME } from '../src/shared/windowsReleaseChannel';

/** 冒烟不访问真实用户目录；成功或失败都由父进程回收本次创建的临时目录。 */
export const runWindowsReleaseNativeSmoke = async (
  unpacked: string,
  output: string,
  env: NodeJS.ProcessEnv,
  run: (
    command: string,
    args: string[],
    childEnv: NodeJS.ProcessEnv,
    timeout: number
  ) => Promise<void>
): Promise<void> => {
  const directory = await mkdtemp(
    join(tmpdir(), 'interviewer-windows-release-smoke-')
  );
  try {
    await run(
      join(unpacked, `${WINDOWS_RELEASE_APP_NAME}.exe`),
      ['--windows-native-smoke'],
      {
        ...env,
        WINDOWS_RELEASE_SMOKE_OUTPUT: output,
        WINDOWS_RELEASE_SMOKE_USER_DATA: directory,
      },
      180_000
    );
  } finally {
    await rm(directory, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 200,
    });
  }
};
