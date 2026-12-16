// Local dual-version smoke helpers and runner for generic update feeds.
import { readFile, writeFile, access, rm } from 'node:fs/promises';
import { constants } from 'node:fs';
import { resolve, join } from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const PACKAGE_VERSION_PATTERN = /"version"\s*:\s*"([^"]+)"/;
const ABOUT_VERSION_PATTERN = /version:\s*'([^']+)'/;

export const decrementPatchVersion = (version: string): string => {
  const parts = version.split('.');
  if (parts.length !== 3) {
    throw new Error(`invalid semver: ${version}`);
  }
  const [majorRaw, minorRaw, patchRaw] = parts;
  const major = Number.parseInt(majorRaw, 10);
  const minor = Number.parseInt(minorRaw, 10);
  const patch = Number.parseInt(patchRaw, 10);
  if (
    Number.isNaN(major) ||
    Number.isNaN(minor) ||
    Number.isNaN(patch)
  ) {
    throw new Error(`invalid semver: ${version}`);
  }
  if (patch <= 0) {
    throw new Error(
      `patch version must be greater than 0 to derive previous version: ${version}`
    );
  }
  return `${major}.${minor}.${patch - 1}`;
};

const extractVersion = (
  content: string,
  pattern: RegExp,
  label: string
): string => {
  const match = content.match(pattern);
  const version = match?.[1]?.trim();
  if (!version) {
    throw new Error(`unable to extract ${label} version`);
  }
  return version;
};

export const replacePackageVersion = (
  content: string,
  version: string
): string => {
  if (!PACKAGE_VERSION_PATTERN.test(content)) {
    throw new Error('unable to replace package.json version');
  }
  return content.replace(
    PACKAGE_VERSION_PATTERN,
    `"version": "${version}"`
  );
};

export const replaceAboutVersion = (
  content: string,
  version: string
): string => {
  if (!ABOUT_VERSION_PATTERN.test(content)) {
    throw new Error('unable to replace AboutScreen version');
  }
  return content.replace(ABOUT_VERSION_PATTERN, `version: '${version}'`);
};

export const planLocalUpdateSmokeVersions = (input: {
  packageJsonContent: string;
  aboutScreenContent: string;
}) => {
  const currentVersion = extractVersion(
    input.packageJsonContent,
    PACKAGE_VERSION_PATTERN,
    'package.json'
  );
  const aboutVersion = extractVersion(
    input.aboutScreenContent,
    ABOUT_VERSION_PATTERN,
    'AboutScreen'
  );
  if (currentVersion !== aboutVersion) {
    throw new Error(
      `version mismatch between package.json (${currentVersion}) and AboutScreen (${aboutVersion})`
    );
  }
  const previousVersion = decrementPatchVersion(currentVersion);
  return {
    currentVersion,
    previousVersion,
    previousPackageJsonContent: replacePackageVersion(
      input.packageJsonContent,
      previousVersion
    ),
    previousAboutScreenContent: replaceAboutVersion(
      input.aboutScreenContent,
      previousVersion
    ),
  };
};

type RunLocalUpdateSmokeInput = {
  cwd?: string;
  packageJsonPath?: string;
  aboutScreenPath?: string;
  feedDir?: string;
  updateBaseUrl?: string;
  log?: (message: string) => void;
  removeDirectory?: (path: string) => Promise<void>;
  runCommand?: (
    command: string,
    args: string[],
    options: { cwd: string; env: NodeJS.ProcessEnv }
  ) => Promise<void>;
};

const verifyBuildArtifacts = async (input: {
  cwd: string;
  version: string;
  updateBaseUrl: string;
  feedDir: string;
}) => {
  const appUpdatePath = resolve(
    input.cwd,
    `dist/v${input.version}/mac-arm64/面试舱.app/Contents/Resources/app-update.yml`
  );
  const appUpdateContent = await readFile(appUpdatePath, 'utf8');
  if (!appUpdateContent.includes(`url: ${input.updateBaseUrl}`)) {
    throw new Error(
      `app-update.yml does not contain expected update url for ${input.version}`
    );
  }
  const latestMacPath = resolve(input.cwd, `dist/v${input.version}/latest-mac.yml`);
  await access(latestMacPath, constants.R_OK);
  const latestFeedPath = join(input.feedDir, 'latest-mac.yml');
  await access(latestFeedPath, constants.R_OK);
  const latestFeedContent = await readFile(latestFeedPath, 'utf8');
  if (!latestFeedContent.includes(`version: ${input.version}`)) {
    throw new Error(
      `latest-mac.yml in feed does not point to expected version ${input.version}`
    );
  }
};

const defaultRunCommand: NonNullable<RunLocalUpdateSmokeInput['runCommand']> =
  async (command, args, options) => {
    await new Promise<void>((resolveRun, rejectRun) => {
      const child = spawn(command, args, {
        cwd: options.cwd,
        env: options.env,
        stdio: 'inherit',
      });
      child.on('exit', code => {
        if (code === 0) {
          resolveRun();
          return;
        }
        rejectRun(
          new Error(`${command} ${args.join(' ')} failed with exit code ${code}`)
        );
      });
      child.on('error', rejectRun);
    });
  };

const defaultRemoveDirectory: NonNullable<
  RunLocalUpdateSmokeInput['removeDirectory']
> = async path => {
  await rm(path, {
    force: true,
    recursive: true,
  });
};

export const runLocalUpdateSmoke = async (
  input: RunLocalUpdateSmokeInput = {}
) => {
  const cwd = resolve(input.cwd ?? process.cwd());
  const packageJsonPath = resolve(input.packageJsonPath ?? join(cwd, 'package.json'));
  const aboutScreenPath = resolve(
    input.aboutScreenPath ??
      join(cwd, 'src/renderer/features/about/ui/AboutScreen.tsx')
  );
  const feedDir = input.feedDir?.trim() ?? process.env.ELECTRON_UPDATE_FEED_DIR?.trim();
  const updateBaseUrl =
    input.updateBaseUrl?.trim() ??
    process.env.ELECTRON_UPDATE_BASE_URL?.trim();
  if (!feedDir) {
    throw new Error('missing ELECTRON_UPDATE_FEED_DIR');
  }
  if (!updateBaseUrl) {
    throw new Error('missing ELECTRON_UPDATE_BASE_URL');
  }

  const log = input.log ?? (message => process.stdout.write(`${message}\n`));
  const runCommand = input.runCommand ?? defaultRunCommand;
  const removeDirectory = input.removeDirectory ?? defaultRemoveDirectory;
  const originalPackageJsonContent = await readFile(packageJsonPath, 'utf8');
  const originalAboutScreenContent = await readFile(aboutScreenPath, 'utf8');
  const plan = planLocalUpdateSmokeVersions({
    packageJsonContent: originalPackageJsonContent,
    aboutScreenContent: originalAboutScreenContent,
  });

  log('[smoke] shared prep');
  await runCommand(
    'pnpm',
    ['run', 'sync:vad-assets'],
    {
      cwd,
      env: process.env,
    }
  );
  await runCommand(
    'pnpm',
    ['run', 'auto-native-electron'],
    {
      cwd,
      env: process.env,
    }
  );

  const buildVersion = async (version: string): Promise<void> => {
    log(`[smoke] build ${version}`);
    await removeDirectory(resolve(cwd, `dist/v${version}`));
    await runCommand(
      'pnpm',
      ['run', 'prebuild'],
      {
        cwd,
        env: process.env,
      }
    );
    await runCommand(
      'pnpm',
      ['run', 'package:prod:mac:adhoc:app'],
      {
        cwd,
        env: process.env,
      }
    );
    await runCommand(
      'pnpm',
      ['run', 'package:prod:mac:adhoc:resign'],
      {
        cwd,
        env: process.env,
      }
    );
    await runCommand(
      'pnpm',
      ['run', 'package:prod:mac:adhoc:artifacts'],
      {
        cwd,
        env: process.env,
      }
    );
    await runCommand(
      'pnpm',
      ['run', 'update:feed:sync'],
      {
        cwd,
        env: process.env,
      }
    );
    await verifyBuildArtifacts({
      cwd,
      version,
      updateBaseUrl,
      feedDir: resolve(feedDir),
    });
  };

  try {
    await writeFile(packageJsonPath, plan.previousPackageJsonContent, 'utf8');
    await writeFile(
      aboutScreenPath,
      plan.previousAboutScreenContent,
      'utf8'
    );
    await buildVersion(plan.previousVersion);

    await writeFile(packageJsonPath, originalPackageJsonContent, 'utf8');
    await writeFile(aboutScreenPath, originalAboutScreenContent, 'utf8');
    await buildVersion(plan.currentVersion);
  } finally {
    await writeFile(packageJsonPath, originalPackageJsonContent, 'utf8');
    await writeFile(aboutScreenPath, originalAboutScreenContent, 'utf8');
  }

  log(
    `[smoke] ready: install dist/v${plan.previousVersion} and update to ${plan.currentVersion}`
  );

  return {
    previousVersion: plan.previousVersion,
    currentVersion: plan.currentVersion,
    feedDir: resolve(feedDir),
    updateBaseUrl,
  };
};

const runCli = async (): Promise<void> => {
  await runLocalUpdateSmoke();
};

if (process.argv[1]) {
  const entryHref = pathToFileURL(resolve(process.argv[1])).href;
  if (import.meta.url === entryHref) {
    void runCli().catch(error => {
      process.stderr.write(
        `${error instanceof Error ? error.message : 'local smoke failed'}\n`
      );
      process.exit(1);
    });
  }
}
