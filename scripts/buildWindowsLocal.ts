// 一键 Windows 候选构建 CLI；须由 pnpm 启动以复用固定版本的包管理器。
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { version as baseVersion } from '../package.json';
import { pullAndBuildWindows } from './windowsPullAndBuild';

const main = async (): Promise<void> => {
  if (process.platform !== 'win32' || process.arch !== 'x64') {
    throw new Error('windows_x64_builder_required');
  }
  const pnpmCli = process.env.npm_execpath;
  if (!pnpmCli || !/\.(c?js|mjs)$/.test(pnpmCli)) {
    throw new Error('run_with_pnpm_required');
  }
  process.chdir(fileURLToPath(new URL('../', import.meta.url)));
  const timestamp = new Date().toISOString().replace(/\D/g, '');
  const version = process.argv[2] ?? `${baseVersion}-rc.${timestamp}`;
  // 校验公开版本，避免无效参数在拉取/安装后才失败。
  if (!/^\d+\.\d+\.\d+-rc\.[0-9A-Za-z.-]+$/.test(version)) {
    throw new Error('windows_build_rc_version_required');
  }
  const outputName = `windows-local-${version}-${timestamp}`;
  const run = (
    command: string,
    args: string[],
    env = process.env
  ): Promise<string> =>
    new Promise((resolve, reject) => {
      const child = spawn(command, args, {
        env,
        stdio: ['ignore', 'pipe', 'inherit'],
      });
      let stdout = '';
      child.stdout.on('data', chunk => {
        stdout += chunk.toString();
        process.stdout.write(chunk);
      });
      child.once('error', reject);
      child.once('exit', code =>
        code === 0
          ? resolve(stdout)
          : reject(
              new Error(`windows_build_command_failed: ${command} (${code})`)
            )
      );
    });
  const commit = await pullAndBuildWindows({
    run,
    platform: process.platform,
    node: process.execPath,
    pnpmCli,
    version,
    outputName,
    env: process.env,
  });
  process.stdout.write(
    `\nBuilt ${version} from ${commit}\nOutput: dist/${outputName}\nNot installed, launched, or published.\n`
  );
};

void main().catch(error => {
  process.stderr.write(
    `${error instanceof Error ? error.message : 'windows_build_failed'}\n`
  );
  process.exitCode = 1;
});
