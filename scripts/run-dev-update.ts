// Starts electron-vite dev with dev-mode updater configuration.
import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import packageJson from '../package.json';
import { resolveDevStartupPlan } from '../src/lib/electron-app/dev/resolveDevStartupPlan';
import {
  buildDevAppUpdateConfig,
  resolveDevUpdateAppVersion,
} from '../src/lib/electron-app/release/utils/devUpdateConfig';

const currentDir = resolve(fileURLToPath(new URL('.', import.meta.url)));
const cwd = resolve(currentDir, '..');

const runCommand = (
  command: string,
  args: string[],
  env: NodeJS.ProcessEnv
): Promise<void> =>
  new Promise((resolveRun, rejectRun) => {
    const child = spawn(command, args, {
      cwd,
      env,
      stdio: 'inherit',
    });
    child.on('error', rejectRun);
    child.on('exit', code => {
      if (code === 0) {
        resolveRun();
        return;
      }
      rejectRun(
        new Error(`${command} ${args.join(' ')} failed with exit code ${code}`)
      );
    });
  });

const resolveLatestFeedVersion = async (
  baseUrl: string
): Promise<string | undefined> => {
  const latestUrl = new URL('latest-mac.yml', baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`);
  const response = await fetch(latestUrl);
  if (!response.ok) {
    throw new Error(`failed to read ${latestUrl.toString()}: ${response.status}`);
  }
  const content = await response.text();
  const match = content.match(/^version:\s*([^\s]+)\s*$/m);
  return match?.[1];
};

const main = async () => {
  const baseUrl = process.env.ELECTRON_UPDATE_BASE_URL?.trim();
  if (!baseUrl) {
    throw new Error('missing ELECTRON_UPDATE_BASE_URL');
  }

  const devConfigPath = join(cwd, 'dev-app-update.yml');
  const latestFeedVersion = await resolveLatestFeedVersion(baseUrl);
  const devAppVersion = resolveDevUpdateAppVersion(
    packageJson.version,
    latestFeedVersion
  );
  await writeFile(
    devConfigPath,
    buildDevAppUpdateConfig(baseUrl, packageJson.name),
    'utf8'
  );

  const devPlan = resolveDevStartupPlan({ projectRoot: cwd, platform: process.platform, env: process.env });
  const env = {
    ...process.env,
    ...devPlan.launchEnv,
    NODE_ENV: 'development',
    ELECTRON_UPDATE_DEV: '1',
    ELECTRON_UPDATE_DEV_APP_VERSION: devAppVersion,
  };

  process.stdout.write(
    `[dev-update] using app version ${devAppVersion} against ${packageJson.version} (feed ${latestFeedVersion ?? 'unknown'})\n`
  );
  process.stdout.write(`[dev-update] wrote ${devConfigPath}\n`);

  await runCommand('pnpm', ['run', 'auto-native-electron'], env);
  await runCommand('pnpm', ['exec', 'electron-vite', 'dev', '--watch'], env);
};

void main().catch(error => {
  process.stderr.write(
    `${error instanceof Error ? error.message : 'dev update failed'}\n`
  );
  process.exit(1);
});
