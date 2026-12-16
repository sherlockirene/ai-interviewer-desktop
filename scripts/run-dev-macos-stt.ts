// 启动完整签名的 macOS Speech 开发应用，并转发应用标准日志。
import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { constants, accessSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';

import packageJson from '../package.json';
import { resolveDevStartupPlan } from '../src/lib/electron-app/dev/resolveDevStartupPlan';
import {
  buildPackagedDevOpenEnv,
  findConflictingAppPaths,
  findRunningAppPaths,
  resolvePackagedDevPlan,
} from './packagedDevPlan';

const cwd = process.cwd();

const startLogTail = (
  /** 中文：正式权限 Bundle 写入的标准输出日志路径。 */
  stdoutPath: string,
  /** 中文：正式权限 Bundle 写入的标准错误日志路径。 */
  stderrPath: string
) =>
  spawn('tail', ['-n', '0', '-F', stdoutPath, stderrPath], {
    cwd,
    stdio: 'inherit',
  });

const runCommand = (
  /** 中文：需要执行的开发准备或打包应用启动命令。 */
  command: string,
  /** 中文：传给命令的参数。 */
  args: string[],
  /** 中文：命令启动时使用的环境快照。 */
  env: NodeJS.ProcessEnv
): Promise<void> => {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env,
      stdio: 'inherit',
    });
    child.on('exit', code => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(`macOS STT app exited with code ${code ?? 1}`));
    });
    child.on('error', reject);
  });
};

const wait = (milliseconds: number): Promise<void> =>
  new Promise(resolve => setTimeout(resolve, milliseconds));

const startRendererDevServer = (
  /** 中文：Renderer-only Vite 服务的启动计划。 */
  packagedPlan: ReturnType<typeof resolvePackagedDevPlan>,
  /** 中文：Renderer 开发服务继承的环境快照。 */
  env: NodeJS.ProcessEnv
): ChildProcess =>
  spawn(
    packagedPlan.rendererDevServerCommand,
    packagedPlan.rendererDevServerArgs,
    {
      cwd,
      env: {
        ...env,
        NODE_ENV: 'development',
        ELECTRON_RENDERER_URL: packagedPlan.rendererDevServerUrl,
      },
      stdio: 'inherit',
    }
  );

const waitForRendererDevServer = async (
  /** 中文：待检测的 Renderer Vite 服务地址。 */
  serverUrl: string,
  /** 中文：Renderer-only 服务进程，用于尽早发现启动失败。 */
  serverProcess: ChildProcess,
  /** 中文：服务启动允许等待的最长时间，单位为毫秒。 */
  timeoutMs = 15_000
): Promise<void> => {
  const deadline = Date.now() + timeoutMs;
  let processError: Error | null = null;
  serverProcess.once('error', error => {
    processError = error instanceof Error ? error : new Error(String(error));
  });
  while (Date.now() < deadline) {
    if (processError) {
      throw processError;
    }
    if (serverProcess.exitCode !== null || serverProcess.signalCode !== null) {
      throw new Error('Renderer dev server exited before becoming ready');
    }
    try {
      const response = await fetch(serverUrl, {
        signal: AbortSignal.timeout(1_000),
      });
      if (response.ok) {
        return;
      }
    } catch {
      // 中文：服务启动中的连接失败只继续有限轮询，超时后再报告明确错误。
    }
    await wait(100);
  }
  throw new Error(`Renderer dev server did not become ready: ${serverUrl}`);
};

const stopChildProcess = (
  /** 中文：需要在打包 App 退出后释放的 Renderer-only 服务进程。 */
  child: ChildProcess
): void => {
  if (child.exitCode === null && child.signalCode === null && !child.killed) {
    child.kill('SIGTERM');
  }
};

/**
 * 启动前阻止旧安装包占用 Electron 单实例锁。
 *
 * `/usr/bin/open` 在这种情况下可能返回成功，但真正打开的是旧实例，
 * 会让开发者误以为新代码和新权限配置已经生效。
 */
const assertNoRunningAppInstance = (
  /** 中文：当前启动器准备运行的打包开发应用计划。 */
  packagedPlan: ReturnType<typeof resolvePackagedDevPlan>
): void => {
  const expectedAppPath = resolve(cwd, packagedPlan.appPath);
  const productName = basename(expectedAppPath, '.app');
  let psOutput: string;
  try {
    psOutput = execFileSync('ps', ['-axo', 'command='], {
      encoding: 'utf8',
    });
  } catch (error) {
    throw new Error(
      `无法检查 ${productName} 的运行实例：${
        error instanceof Error ? error.message : String(error)
      }`
    );
  }

  const runningAppPaths = findRunningAppPaths({
    /** 中文：读取 macOS 当前所有进程的命令行。 */
    psOutput,
    /** 中文：只匹配当前产品的主进程，排除 Electron Helper。 */
    productName,
  });
  if (runningAppPaths.length === 0) {
    return;
  }

  const conflictingAppPaths = findConflictingAppPaths({
    /** 中文：复用同一份进程快照判断其他路径的应用实例。 */
    psOutput,
    /** 中文：排除本次准备启动的 dev Bundle。 */
    expectedAppPath,
    /** 中文：只匹配产品主进程。 */
    productName,
  });
  if (conflictingAppPaths.length > 0) {
    throw new Error(
      `检测到另一个同产品 Electron 实例正在运行：${conflictingAppPaths.join(
        '、'
      )}。请先完全退出该应用，再执行 pnpm dev:stt。`
    );
  }

  const sameDevAppRunning = runningAppPaths.some(
    appPath => resolve(appPath) === expectedAppPath
  );
  if (sameDevAppRunning) {
    throw new Error(
      `当前 dev Bundle 已在运行：${expectedAppPath}。请先退出它，再重新执行 pnpm dev:stt。`
    );
  }

  throw new Error(
    `检测到 ${productName} 的运行实例，请先完全退出后再执行 pnpm dev:stt。`
  );
};

const main = async () => {
  const baseEnv = { ...process.env };
  const plan = resolveDevStartupPlan({
    projectRoot: cwd,
    platform: process.platform,
    env: baseEnv,
  });
  const launchEnv = { ...baseEnv, ...plan.launchEnv };
  for (const setupCommand of plan.setupCommands) {
    await runCommand(setupCommand.command, setupCommand.args, launchEnv);
  }
  const packagedPlan = resolvePackagedDevPlan(
    {
      platform: process.platform,
      arch: process.arch,
      version: packageJson.version,
      productName: packageJson.displayName,
    },
    baseEnv.REMOTE_DEBUGGING_PORT
      ? Number(baseEnv.REMOTE_DEBUGGING_PORT)
      : undefined
  );
  accessSync(packagedPlan.appPath, constants.R_OK);
  assertNoRunningAppInstance(packagedPlan);
  mkdirSync(packagedPlan.logDirectory, { recursive: true });
  writeFileSync(packagedPlan.stdoutPath, '');
  writeFileSync(packagedPlan.stderrPath, '');
  const rendererDevServer = startRendererDevServer(packagedPlan, launchEnv);
  try {
    await waitForRendererDevServer(
      packagedPlan.rendererDevServerUrl,
      rendererDevServer
    );
  } catch (error) {
    stopChildProcess(rendererDevServer);
    throw error;
  }
  const logTail = startLogTail(
    packagedPlan.stdoutPath,
    packagedPlan.stderrPath
  );
  try {
    await runCommand(packagedPlan.launchCommand, [...buildPackagedDevOpenEnv(launchEnv), ...packagedPlan.launchArgs], {
      ...launchEnv,
      /** 中文：直接启动和 open --args 都携带同一个 HMR 地址。 */
      ELECTRON_RENDERER_URL: packagedPlan.rendererDevServerUrl,
    });
  } finally {
    logTail.kill();
    stopChildProcess(rendererDevServer);
  }
};

void main().catch(error => {
  process.stderr.write(
    `${error instanceof Error ? error.message : 'macOS STT startup failed'}\n`
  );
  process.exit(1);
});
