// 在 Windows x64 构建并验证测试包；不调用既有 Mac 发布命令。
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFile,
  mkdir,
  readFile,
  readdir,
  rm,
  writeFile,
} from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { main as appMain } from '../package.json';
import { getDevFolder } from '../src/lib/electron-app/release/utils/path';
import { WINDOWS_TEST_APP_NAME } from '../src/shared/windowsTestChannel';
import { prepareWindowsTestApp } from './prepareWindowsTestApp';
import {
  createWindowsTestBuildEnvironment,
  resolveWindowsTestBuild,
  resolveWindowsTestOutputDirectory,
} from './windowsTestBuild';

const run = (
  command: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  timeout = 15 * 60_000,
  shell = false
): Promise<void> =>
  new Promise((resolve, reject) => {
    const child = spawn(command, args, { env, stdio: 'inherit', shell });
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error('windows_build_command_timeout'));
    }, timeout);
    child.once('error', error => {
      clearTimeout(timer);
      reject(error);
    });
    child.once('exit', code => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error('windows_build_command_failed'));
    });
  });

const main = async () => {
  if (process.platform !== 'win32' || process.arch !== 'x64')
    throw new Error('windows_x64_builder_required');
  const metadata = resolveWindowsTestBuild(process.env);
  const env = createWindowsTestBuildEnvironment(process.env);
  const outputDirectory = resolveWindowsTestOutputDirectory(process.env);
  const pnpmCli = process.env.npm_execpath;
  if (!pnpmCli || !/\.(c?js|mjs)$/.test(pnpmCli))
    throw new Error('run_with_pnpm_required');
  const pnpm = (args: string[]) =>
    run(process.execPath, [pnpmCli, ...args], env);
  await rm(outputDirectory, { recursive: true, force: true });
  await mkdir('resources/windows-test', { recursive: true });
  await writeFile(
    'resources/windows-test/build.json',
    JSON.stringify(metadata, null, 2)
  );
  await pnpm(['run', 'sync:vad-assets']);
  await pnpm(['run', 'prebuild']);
  await pnpm(['run', 'download:qdrant:windows']);
  await pnpm(['run', 'auto-native-electron']);
  await prepareWindowsTestApp({
    projectRoot: process.cwd(),
    appDirectory: resolve(getDevFolder(appMain)),
  });
  const builderArgs = [
    'exec',
    'electron-builder',
    '--config',
    'electron-builder.windows-test.ts',
    '--publish',
    'never',
    '--x64',
  ];
  await pnpm([...builderArgs, '--win', '--dir']);
  const unpacked = resolve(outputDirectory, 'win-unpacked');
  const output = resolve(outputDirectory, 'native-smoke.json');
  await run(
    join(unpacked, `${WINDOWS_TEST_APP_NAME}.exe`),
    ['--windows-test-smoke'],
    { ...env, WINDOWS_TEST_SMOKE_OUTPUT: output },
    180_000
  );
  const smoke = JSON.parse(await readFile(output, 'utf8'));
  if (smoke.ok !== true) throw new Error('windows_native_smoke_failed');
  await pnpm([...builderArgs, '--win', 'nsis', '--prepackaged', unpacked]);
  const directory = resolve(outputDirectory);
  await copyFile(
    'resources/windows-test/build.json',
    join(directory, 'build.json')
  );
  await copyFile(
    'docs/WINDOWS_TESTING.md',
    join(directory, 'WINDOWS_TESTING.md')
  );
  const checksums = [];
  for (const file of await readdir(directory)) {
    if (!file.endsWith('-setup.exe')) continue;
    const data = await readFile(join(directory, file));
    checksums.push(
      `${createHash('sha256').update(data).digest('hex')}  ${file}`
    );
  }
  if (!checksums.length) throw new Error('windows_installer_missing');
  await writeFile(
    join(directory, 'SHA256SUMS.txt'),
    `${checksums.join('\n')}\n`
  );
};

void main().catch(error => {
  process.stderr.write(
    `${error instanceof Error ? error.message : 'windows_build_failed'}\n`
  );
  process.exitCode = 1;
});
