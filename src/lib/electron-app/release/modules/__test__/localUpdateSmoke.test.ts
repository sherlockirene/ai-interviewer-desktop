import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  decrementPatchVersion,
  planLocalUpdateSmokeVersions,
  replaceAboutVersion,
  replacePackageVersion,
  runLocalUpdateSmoke,
} from '../localUpdateSmoke';

describe('localUpdateSmoke version planning', () => {
  it('derives previous patch version and rewrites tracked files', () => {
    const packageJsonContent = JSON.stringify(
      {
        name: 'ai-interviewer',
        version: '0.0.2',
      },
      null,
      2
    );
    const aboutScreenContent = `
const ABOUT_DATA = {
  version: '0.0.2',
};
`;

    const plan = planLocalUpdateSmokeVersions({
      packageJsonContent,
      aboutScreenContent,
    });

    expect(plan.currentVersion).toBe('0.0.2');
    expect(plan.previousVersion).toBe('0.0.1');
    expect(replacePackageVersion(packageJsonContent, plan.previousVersion))
      .toContain('"version": "0.0.1"');
    expect(replaceAboutVersion(aboutScreenContent, plan.previousVersion))
      .toContain("version: '0.0.1'");
  });

  it('rejects mismatched source versions', () => {
    expect(() =>
      planLocalUpdateSmokeVersions({
        packageJsonContent: JSON.stringify(
          { name: 'ai-interviewer', version: '0.0.2' },
          null,
          2
        ),
        aboutScreenContent: "const ABOUT_DATA = { version: '0.0.3' };",
      })
    ).toThrowError(/version mismatch/i);
  });

  it('rejects patch-zero version because no previous smoke version exists', () => {
    expect(() => decrementPatchVersion('0.1.0')).toThrowError(
      /patch version/i
    );
  });

  it('cleans each version output directory before packaging artifacts', async () => {
    const cwd = await mkdtemp(join(tmpdir(), 'local-update-smoke-'));
    const packageJsonPath = resolve(cwd, 'package.json');
    const aboutScreenPath = resolve(
      cwd,
      'src/renderer/features/about/ui/AboutScreen.tsx'
    );
    const feedDir = resolve(cwd, 'feed');
    await mkdir(resolve(cwd, 'src/renderer/features/about/ui'), {
      recursive: true,
    });
    await mkdir(feedDir, { recursive: true });
    await writeFile(
      packageJsonPath,
      JSON.stringify({ name: 'ai-interviewer', version: '0.0.2' }, null, 2)
    );
    await writeFile(
      aboutScreenPath,
      "const ABOUT_DATA = { version: '0.0.2' };"
    );
    await writeFile(resolve(feedDir, 'latest-mac.yml'), 'version: 0.0.2\n');

    const removedPaths: string[] = [];
    const commandCalls: Array<{
      command: string;
      args: string[];
      provider?: string;
      updateBaseUrl?: string;
    }> = [];

    const artifactSetupByVersion: Record<string, () => Promise<void>> = {
      '0.0.1': async () => {
        const appUpdateDir = resolve(
          cwd,
          'dist/v0.0.1/mac-arm64/面试舱.app/Contents/Resources'
        );
        await mkdir(appUpdateDir, { recursive: true });
        await writeFile(
          resolve(appUpdateDir, 'app-update.yml'),
          'url: http://127.0.0.1:5500\n'
        );
        await writeFile(resolve(cwd, 'dist/v0.0.1/latest-mac.yml'), 'version: 0.0.1\n');
        await writeFile(resolve(feedDir, 'latest-mac.yml'), 'version: 0.0.1\n');
      },
      '0.0.2': async () => {
        const appUpdateDir = resolve(
          cwd,
          'dist/v0.0.2/mac-arm64/面试舱.app/Contents/Resources'
        );
        await mkdir(appUpdateDir, { recursive: true });
        await writeFile(
          resolve(appUpdateDir, 'app-update.yml'),
          'url: http://127.0.0.1:5500\n'
        );
        await writeFile(resolve(cwd, 'dist/v0.0.2/latest-mac.yml'), 'version: 0.0.2\n');
        await writeFile(resolve(feedDir, 'latest-mac.yml'), 'version: 0.0.2\n');
      },
    };

    await runLocalUpdateSmoke({
      cwd,
      packageJsonPath,
      aboutScreenPath,
      feedDir,
      updateBaseUrl: 'http://127.0.0.1:5500',
      log: () => undefined,
      removeDirectory: async path => {
        removedPaths.push(path);
      },
      runCommand: async (command, args, options) => {
        commandCalls.push({
          command,
          args,
          provider: options.env.ELECTRON_UPDATE_PROVIDER,
          updateBaseUrl: options.env.ELECTRON_UPDATE_BASE_URL,
        });
        if (
          command === 'pnpm' &&
          args[0] === 'run' &&
          args[1] === 'update:feed:sync'
        ) {
          const packageJsonContent = await readFile(packageJsonPath, 'utf8');
          const version = JSON.parse(packageJsonContent).version as string;
          await artifactSetupByVersion[version]();
        }
      },
    });

    expect(removedPaths).toEqual([
      resolve(cwd, 'dist/v0.0.1'),
      resolve(cwd, 'dist/v0.0.2'),
    ]);
    expect(
      commandCalls.filter(
        ({ command, args }) =>
          command === 'pnpm' &&
          args[0] === 'run' &&
          args[1] === 'package:prod:mac:adhoc:artifacts'
      )
    ).toHaveLength(2);
    expect(
      commandCalls
        .filter(({ args }) => args[1] === 'package:prod:mac:adhoc:app')
        .every(
          call =>
            call.provider === 'generic' &&
            call.updateBaseUrl === 'http://127.0.0.1:5500'
        )
    ).toBe(true);
  });
});
