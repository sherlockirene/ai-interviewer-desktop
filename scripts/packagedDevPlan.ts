// 解析 electron-builder 生成的 macOS 开发应用启动路径。
import { join, resolve } from 'node:path';

import { normalizeMacReleaseArch } from './releaseArchitecture';

const RENDERER_DEV_SERVER_URL = 'http://localhost:4927';
const RENDERER_DEV_SERVER_COMMAND = 'pnpm';
const RENDERER_DEV_SERVER_ARGS = [
  'exec',
  'tsx',
  './scripts/run-renderer-dev-server.ts',
] as const;
const RENDERER_DEV_SERVER_ARGUMENT = `--renderer-dev-server-url=${RENDERER_DEV_SERVER_URL}`;

/** 完整签名开发应用的路径解析输入。 */
export interface PackagedDevPlanInput {
  platform: NodeJS.Platform;
  arch: string;
  version: string;
  productName: string;
}

/** macOS open 不继承终端环境；只传非敏感的开发身份与本地服务地址。 */
export const buildPackagedDevOpenEnv = (env: NodeJS.ProcessEnv): string[] => {
  const args = ['--env', 'INTERVIEWER_DEV_PROFILE=1'];
  if (env.INTERVIEWER_DEV_LOCAL_QDRANT === '1') {
    args.push('--env', 'INTERVIEWER_DEV_LOCAL_QDRANT=1', '--env', 'QDRANT_URL=http://127.0.0.1:16343');
  } else {
    // 主进程只需知道服务为远端；真实地址留在 renderer 环境，避免暴露在进程参数中。
    args.push('--env', 'QDRANT_URL=https://remote.invalid');
  }
  return args;
};

/** 完整签名开发应用及其 LaunchServices 启动参数。 */
export interface PackagedDevPlan {
  /** 中文：正式权限 Bundle 连接的 Renderer HMR 服务地址。 */
  rendererDevServerUrl: string;
  /** 中文：启动 Renderer-only Vite 服务的命令。 */
  rendererDevServerCommand: string;
  /** 中文：启动 Renderer-only Vite 服务的参数。 */
  rendererDevServerArgs: readonly string[];
  appPath: string;
  /** macOS Speech 开发应用写入标准流的本地日志目录。 */
  logDirectory: string;
  stdoutPath: string;
  stderrPath: string;
  launchCommand: '/usr/bin/open';
  launchArgs: string[];
}

/** macOS 进程列表中用于查找产品主进程的参数。 */
export type FindRunningAppPathsInput = {
  /** 中文：`ps -axo command=` 返回的进程命令行文本。 */
  psOutput: string;
  /** 中文：应用主进程使用的产品名，用于排除 Electron Helper。 */
  productName: string;
};

/** 中文：查找同产品但不是当前打包路径的应用实例的参数。 */
export type FindConflictingAppPathsInput = FindRunningAppPathsInput & {
  /** 中文：当前启动器即将运行的打包应用路径。 */
  expectedAppPath: string;
};

/**
 * 找出进程列表中的产品主应用实例。
 *
 * 只匹配 `Contents/MacOS/<产品名>`，不会把 Electron Helper 当成应用实例。
 */
export const findRunningAppPaths = ({
  psOutput,
  productName,
}: FindRunningAppPathsInput): string[] => {
  const appPathSuffix = `/${productName}.app`;
  const executableSuffix = `${appPathSuffix}/Contents/MacOS/${productName}`;
  const runningPaths = new Set<string>();

  for (const processLine of psOutput.split('\n')) {
    const command = processLine.trim();
    const executableIndex = command.indexOf(executableSuffix);
    if (executableIndex < 0) {
      continue;
    }

    const appPath = command.slice(0, executableIndex + appPathSuffix.length);
    runningPaths.add(appPath);
  }

  return [...runningPaths];
};

/**
 * 找出同产品但不是当前打包路径的主应用实例。
 *
 * Electron 的单实例锁按 userData 生效；旧的安装包占用锁时，
 * `/usr/bin/open` 可能正常返回但新 Bundle 实际不会启动。
 */
export const findConflictingAppPaths = ({
  psOutput,
  expectedAppPath,
  productName,
}: FindConflictingAppPathsInput): string[] => {
  const expectedPath = resolve(expectedAppPath);
  return findRunningAppPaths({ psOutput, productName }).filter(
    appPath => resolve(appPath) !== expectedPath
  );
};

export const resolvePackagedDevPlan = (
  input: PackagedDevPlanInput,
  /** 中文：可选的本机 CDP 调试端口，仅供自动化验收连接签名应用。 */
  remoteDebuggingPort?: number
): PackagedDevPlan => {
  if (input.platform !== 'darwin') {
    throw new Error('packaged development mode currently supports macOS only');
  }
  if (
    remoteDebuggingPort !== undefined &&
    (!Number.isInteger(remoteDebuggingPort) ||
      remoteDebuggingPort < 1 ||
      remoteDebuggingPort > 65535)
  ) {
    throw new Error('macOS STT app 调试端口必须在 1 到 65535 之间');
  }
  const arch = normalizeMacReleaseArch(input.arch);
  const appPath = join(
    'dist',
    `v${input.version}`,
    `mac-${arch}`,
    `${input.productName}.app`
  );
  const logDirectory = join('native-build', 'macos-stt-logs');
  const stdoutPath = join(logDirectory, 'app.stdout.log');
  const stderrPath = join(logDirectory, 'app.stderr.log');
  return {
    rendererDevServerUrl: RENDERER_DEV_SERVER_URL,
    rendererDevServerCommand: RENDERER_DEV_SERVER_COMMAND,
    rendererDevServerArgs: RENDERER_DEV_SERVER_ARGS,
    appPath,
    logDirectory,
    stdoutPath,
    stderrPath,
    launchCommand: '/usr/bin/open',
    launchArgs: [
      '-n',
      '-W',
      '--stdout',
      stdoutPath,
      '--stderr',
      stderrPath,
      appPath,
      '--args',
      RENDERER_DEV_SERVER_ARGUMENT,
      ...(remoteDebuggingPort === undefined
        ? []
        : [
            `--remote-debugging-port=${remoteDebuggingPort}`,
            '--skip-react-devtools-install',
          ]),
    ],
  };
};
