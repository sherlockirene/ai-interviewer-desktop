// Windows 正式候选包只在本机生成；原生冒烟通过后才生成 NSIS 和校验清单。
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFile,
  mkdir,
  readFile,
  readdir,
  writeFile,
} from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parse } from 'yaml';
import { main as appMain } from '../package.json';
import { getDevFolder } from '../src/lib/electron-app/release/utils/path';
import { prepareWindowsTestApp } from './prepareWindowsTestApp';
import {
  createWindowsReleaseBuildEnvironment,
  createWindowsReleaseConfiguration,
  resolveWindowsReleaseBuild,
} from './windowsReleaseBuild';
import { runWindowsReleaseNativeSmoke } from './windowsReleaseSmoke';

const run = (
  command: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  timeout = 15 * 60_000
): Promise<void> =>
  new Promise((resolveCommand, reject) => {
    const child = spawn(command, args, { env, stdio: 'inherit' });
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error('windows_release_command_timeout'));
    }, timeout);
    child.once('error', error => {
      clearTimeout(timer);
      reject(error);
    });
    child.once('exit', code => {
      clearTimeout(timer);
      if (code === 0) resolveCommand();
      else reject(new Error('windows_release_command_failed'));
    });
  });

const main = async () => {
  if (process.platform !== 'win32' || process.arch !== 'x64')
    throw new Error('windows_x64_builder_required');
  const metadata = resolveWindowsReleaseBuild(process.env);
  const env = createWindowsReleaseBuildEnvironment(process.env);
  const configuration = createWindowsReleaseConfiguration(metadata, env);
  const outputDirectory = resolve(configuration.directories?.output as string);
  const pnpmCli = process.env.npm_execpath;
  if (!pnpmCli || !/\.(c?js|mjs)$/.test(pnpmCli))
    throw new Error('run_with_pnpm_required');
  const pnpm = (args: string[]) =>
    run(process.execPath, [pnpmCli, ...args], env);
  await mkdir('dist', { recursive: true });
  // 目录存在就停止，不覆盖已经验收或供回滚使用的安装包。
  await mkdir(outputDirectory);
  await mkdir('resources/windows-release', { recursive: true });
  await writeFile(
    'resources/windows-release/build.json',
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
  const builder = [
    'exec',
    'electron-builder',
    '--config',
    'electron-builder.windows-release.ts',
    '--publish',
    'never',
    '--x64',
  ];
  await pnpm([...builder, '--win', '--dir']);
  const unpacked = join(outputDirectory, 'win-unpacked');
  const smokeFile = join(outputDirectory, 'native-smoke.json');
  await runWindowsReleaseNativeSmoke(unpacked, smokeFile, env, run);
  const smoke = JSON.parse(await readFile(smokeFile, 'utf8'));
  if (
    smoke.ok !== true ||
    !['sqlite', 'qdrant', 'localStt', 'localTts', 'cleanup'].every(
      key => smoke.checks?.[key] === 'passed'
    )
  )
    throw new Error('windows_release_native_smoke_failed');
  const bundledMetadata = JSON.parse(
    await readFile(
      join(unpacked, 'resources/windows-release-build.json'),
      'utf8'
    )
  );
  const update = parse(
    await readFile(join(unpacked, 'resources/app-update.yml'), 'utf8')
  );
  if (
    JSON.stringify(bundledMetadata) !== JSON.stringify(metadata) ||
    update.provider !== 'github' ||
    update.owner !== 'sherlockirene' ||
    update.repo !== 'ai-interviewer-desktop' ||
    update.releaseType !== 'release'
  )
    throw new Error('windows_release_bundle_config_mismatch');
  await pnpm([...builder, '--win', 'nsis', '--prepackaged', unpacked]);
  await copyFile(
    'resources/windows-release/build.json',
    join(outputDirectory, 'build.json')
  );
  await copyFile(
    'docs/WINDOWS_RELEASE.md',
    join(outputDirectory, 'WINDOWS_RELEASE.md')
  );
  const checksums: string[] = [];
  for (const file of await readdir(outputDirectory)) {
    if (!file.endsWith('-setup.exe')) continue;
    const data = await readFile(join(outputDirectory, file));
    checksums.push(
      `${createHash('sha256').update(data).digest('hex')}  ${file}`
    );
  }
  if (!checksums.length) throw new Error('windows_release_installer_missing');
  await writeFile(
    join(outputDirectory, 'SHA256SUMS.txt'),
    `${checksums.join('\n')}\n`
  );
};

void main().catch(error => {
  process.stderr.write(
    `${error instanceof Error ? error.message : 'windows_release_failed'}\n`
  );
  process.exitCode = 1;
});
