// 默认快速 electron-vite 开发模式，保留 HMR 与终端日志。
import { spawn } from 'node:child_process';

import { resolveDevStartupPlan } from '../src/lib/electron-app/dev/resolveDevStartupPlan';
import { stopExistingDevApps } from './stopExistingDevApps';

const cwd = process.cwd();

const runCommand = (
  command: string,
  args: string[],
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
      reject(new Error(`${command} exited with code ${code ?? 1}`));
    });
    child.on('error', reject);
  });
};

const main = async () => {
  const baseEnv = { ...process.env };
  const plan = resolveDevStartupPlan({
    projectRoot: cwd,
    platform: process.platform,
    env: baseEnv,
  });
  const launchEnv = { ...baseEnv, ...plan.launchEnv };
  await stopExistingDevApps(cwd);
  for (const setupCommand of plan.setupCommands) {
    await runCommand(setupCommand.command, setupCommand.args, launchEnv);
  }
  await runCommand('pnpm', ['run', 'auto-native-electron'], launchEnv);
  await runCommand(
    'pnpm',
    ['exec', 'electron-vite', 'dev', '--watch'],
    launchEnv
  );
};

void main().catch(error => {
  process.stderr.write(
    `${error instanceof Error ? error.message : 'dev startup failed'}\n`
  );
  process.exit(1);
});
