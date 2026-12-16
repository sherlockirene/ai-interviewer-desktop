import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const PACKAGED_APP_ID = 'com.dalton-menezes.ai-interviewer';
const PACKAGED_PROCESS_NAME = '面试舱';
const STOP_WAIT_INTERVAL_MS = 50;
const STOP_WAIT_TIMEOUT_MS = 20_000;

/** 中文注释：启动开发环境前关闭旧应用所需的可替换系统能力，便于在不触碰真实进程时测试。 */
export type StopExistingMacDevAppsDependencies = {
  /** 目标运行平台；仅 macOS 需要处理已有桌面应用。 */
  platform: NodeJS.Platform;
  /** 当前 worktree 的绝对路径，用于排除其他项目的 Electron。 */
  projectRoot: string;
  /** 执行系统命令的边界；打包 App 未运行时的错误会被忽略。 */
  runCommand: (command: string, args: string[]) => Promise<void>;
  /** 返回工作目录恰好等于当前 worktree 的 Electron 主／辅助进程 PID。 */
  listCurrentWorktreeElectronPids: (projectRoot: string) => Promise<number[]>;
  /** 向已精确识别的旧进程发送终止信号。 */
  terminateProcess: (pid: number) => void;
  /** 判断进程是否仍存在，供有限时间等待使用。 */
  isProcessAlive: (pid: number) => boolean;
  /** 等待下一次进程状态轮询。 */
  wait: (milliseconds: number) => Promise<void>;
};

/**
 * 中文注释：解析 lsof 的 NUL／换行字段输出，只保留工作目录等于当前 worktree 的 Electron PID。
 * @param output `lsof -Fn` 的字段化输出。
 * @param projectRoot 当前 worktree 的绝对路径。
 */
export const parseCurrentWorktreeElectronPids = (
  output: string,
  projectRoot: string
): number[] => {
  const pids = new Set<number>();
  let currentPid: number | null = null;

  for (const field of output.split(/\0|\n/)) {
    if (field.startsWith('p')) {
      const pid = Number(field.slice(1));
      currentPid = Number.isInteger(pid) ? pid : null;
      continue;
    }
    if (field === `n${projectRoot}` && currentPid !== null) {
      pids.add(currentPid);
    }
  }

  return [...pids];
};

const runSystemCommand = async (command: string, args: string[]) => {
  await execFileAsync(command, args);
};

const listCurrentWorktreeElectronPids = async (projectRoot: string) => {
  try {
    const { stdout } = await execFileAsync('lsof', [
      '-a',
      '-c',
      'Electron',
      '-d',
      'cwd',
      '-Fn',
    ]);
    return parseCurrentWorktreeElectronPids(stdout, projectRoot);
  } catch {
    return [];
  }
};

const isProcessAlive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

const wait = (milliseconds: number) =>
  new Promise<void>(resolve => setTimeout(resolve, milliseconds));

const waitForTermination = async (
  pids: number[],
  dependencies: Pick<
    StopExistingMacDevAppsDependencies,
    'isProcessAlive' | 'wait'
  >
) => {
  const deadline = Date.now() + STOP_WAIT_TIMEOUT_MS;
  while (
    pids.some(pid => dependencies.isProcessAlive(pid)) &&
    Date.now() < deadline
  ) {
    await dependencies.wait(STOP_WAIT_INTERVAL_MS);
  }
  if (pids.some(pid => dependencies.isProcessAlive(pid))) {
    throw new Error('开发 Electron 未能退出，请检查仍在运行的实例后重试。');
  }
};

/**
 * 中文注释：只关闭打包版「面试舱」和当前 worktree 的开发 Electron，确保新开发实例独占终端日志。
 * @param dependencies 平台、进程查询及终止能力；生产环境使用下方默认系统实现。
 */
export const stopExistingMacDevApps = async (
  dependencies: StopExistingMacDevAppsDependencies
) => {
  if (dependencies.platform !== 'darwin') {
    return;
  }

  try {
    await dependencies.runCommand('osascript', [
      '-e',
      `tell application id "${PACKAGED_APP_ID}" to quit`,
    ]);
  } catch {
    // 未运行的打包版会返回错误，不应阻断开发启动。
  }

  try {
    await dependencies.runCommand('pkill', [
      '-TERM',
      '-x',
      PACKAGED_PROCESS_NAME,
    ]);
  } catch {
    // 正常退出成功时没有残留进程，pkill 的空匹配同样不应阻断开发启动。
  }

  const electronPids = await dependencies.listCurrentWorktreeElectronPids(
    dependencies.projectRoot
  );
  for (const pid of electronPids) dependencies.terminateProcess(pid);
  await waitForTermination(electronPids, dependencies);
};

/** 中文注释：供默认开发入口调用的真实 macOS 进程关闭实现。 */
export const stopExistingDevApps = async (projectRoot: string) =>
  stopExistingMacDevApps({
    platform: process.platform,
    projectRoot,
    runCommand: runSystemCommand,
    listCurrentWorktreeElectronPids,
    terminateProcess: pid => process.kill(pid, 'SIGTERM'),
    isProcessAlive,
    wait,
  });
