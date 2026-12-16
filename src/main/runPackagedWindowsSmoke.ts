// 显式包内冒烟的启动路由，避免把构建校验逻辑继续堆进主进程入口。
import { app } from 'electron';
import type { Logger } from 'lib/logger/Logger';

interface PackagedWindowsSmokeOptions {
  logger: Logger;
  hasTestIdentity: boolean;
  hasReleaseIdentity: boolean;
  argv?: readonly string[];
  env?: NodeJS.ProcessEnv;
  resources?: string;
  exit?: (code: number) => void;
  runner?: (
    resources: string,
    output: string,
    logger: Logger,
    ports?: { http: number; grpc: number }
  ) => Promise<{ ok: boolean }>;
}

/** 只有对应渠道的显式参数触发冒烟，其他启动直接交回应用主流程。 */
export const runPackagedWindowsSmoke = async ({
  logger,
  hasTestIdentity,
  hasReleaseIdentity,
  argv = process.argv,
  env = process.env,
  resources = process.resourcesPath,
  exit = code => app.exit(code),
  runner = async (...args) =>
    (await import('./runWindowsTestSmoke')).runWindowsTestSmoke(...args),
}: PackagedWindowsSmokeOptions): Promise<boolean> => {
  const release = hasReleaseIdentity && argv.includes('--windows-native-smoke');
  if (!release && !(hasTestIdentity && argv.includes('--windows-test-smoke')))
    return false;
  let success = false;
  try {
    const output = release
      ? env.WINDOWS_RELEASE_SMOKE_OUTPUT
      : env.WINDOWS_TEST_SMOKE_OUTPUT;
    if (!output) throw new Error('smoke_output_required');
    success = (
      await runner(
        resources,
        output,
        logger,
        release ? { http: 26333, grpc: 26334 } : undefined
      )
    ).ok;
  } catch {
    success = false;
  }
  exit(success ? 0 : 1);
  return true;
};
