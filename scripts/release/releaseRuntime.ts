// 发布命令共享的本地配置读取与子进程入口；不输出密钥。
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** 与旧 Mac 发布器相同：已有进程变量优先。 */
export const loadReleaseEnvironment = (root: string): void => {
  let content: string;
  try {
    content = readFileSync(join(root, '.env.release'), 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw error;
  }
  for (const line of content.split(/\r?\n/)) {
    const match = line.trim().match(/^([A-Z][A-Z0-9_]*)=(.*)$/);
    if (match && process.env[match[1]] === undefined)
      process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
};

export const runReleaseCommand = (
  command: string,
  args: string[],
  env = process.env
): Promise<void> =>
  new Promise((resolve, reject) => {
    const child = spawn(command, args, { env, stdio: 'inherit' });
    child.once('error', reject);
    child.once('exit', code =>
      code === 0 ? resolve() : reject(new Error('release_command_failed'))
    );
  });

export const runPnpm = (args: string[], env = process.env): Promise<void> => {
  const cli = process.env.npm_execpath;
  if (!cli || !/\.(c?js|mjs)$/.test(cli))
    throw new Error('run_with_pnpm_required');
  return runReleaseCommand(process.execPath, [cli, ...args], env);
};

export const releaseFailure = (error: unknown): void => {
  // 不转储环境变量或第三方异常对象（可能携带鉴权信息）。
  const raw = error instanceof Error ? error.message : '';
  const detailed = raw.match(
    /^(release_remote_artifact_(?:hash_missing|conflict)): ([A-Za-z0-9._/-]+)$/
  );
  const message = detailed
    ? detailed[1] === 'release_remote_artifact_hash_missing'
      ? `OSS 同版本对象没有 SHA-256 标记，已停止上传：${detailed[2]}。请先人工核对。`
      : `OSS 同版本对象的 SHA-256 与本地产物不同，已停止上传：${detailed[2]}。请勿覆盖该对象。`
    : /^release_[a-z_]+$/.test(raw)
      ? raw
      : 'release_failed_check_command_output';
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
};
