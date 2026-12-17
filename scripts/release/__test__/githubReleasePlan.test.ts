// 仅上传通过发布清单校验的公开安装包，并将 Release 发布做成幂等操作。
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parse, stringify } from 'yaml';
import {
  windowsReleaseFiles,
  writeReleaseManifest,
} from '../releaseArtifactManifest';
import type { ReleaseIdentity } from '../releaseIdentity';

let root: string;
const identity: ReleaseIdentity = {
  version: '0.2.9',
  tag: 'v0.2.9',
  commit: 'a'.repeat(40),
  date: '2026-10-20',
  changes: ['修复下载问题'],
  releases: [
    {
      version: '0.2.9',
      date: '2026-10-20',
      changes: ['修复下载问题'],
    },
  ],
};
const targetRepo = 'sherlockirene/ai-interviewer-desktop';
const ossBaseUrl =
  'https://interviewer-oss-releases.oss-cn-hangzhou.aliyuncs.com';
const windowsExe = 'ai-interviewer-v0.2.9-windows-x64-setup.exe';

const writeWindowsFixture = async () => {
  const directory = join(root, 'dist/windows-release-v0.2.9');
  await mkdir(directory, { recursive: true });
  const installer = 'windows installer';
  const sha512 = createHash('sha512').update(installer).digest('base64');
  const files: Record<string, string> = {
    [windowsExe]: installer,
    [`${windowsExe}.blockmap`]: 'windows blockmap',
    'latest.yml': stringify({
      version: identity.version,
      files: [{ url: windowsExe, sha512, size: installer.length }],
      path: windowsExe,
      sha512,
    }),
    'build.json': JSON.stringify({
      channel: 'windows-release',
      version: identity.version,
      commit: identity.commit,
      signingMode: 'unsigned',
      apiBaseUrl: 'https://api.simpleloop.cn',
      updateBaseUrl: `${ossBaseUrl}/releases/windows/x64`,
    }),
    'native-smoke.json': JSON.stringify({
      ok: true,
      checks: {
        sqlite: 'passed',
        qdrant: 'passed',
        localStt: 'passed',
        cleanup: 'passed',
      },
    }),
    'SHA256SUMS.txt': `${createHash('sha256').update(installer).digest('hex')}  ${windowsExe}\n`,
  };
  for (const [name, contents] of Object.entries(files))
    await writeFile(join(directory, name), contents);
  await writeReleaseManifest(
    root,
    identity,
    'windows',
    'x64',
    directory,
    windowsReleaseFiles(identity.version)
  );
};

const writeMacFixture = async (arch: 'arm64' | 'x64' = 'arm64') => {
  const directory = join(root, 'dist/v0.2.9');
  await mkdir(directory, { recursive: true });
  const prefix = `ai-interviewer-v0.2.9-mac-${arch}`;
  const names = [`${prefix}.dmg`, `${prefix}.zip`];
  for (const name of names) await writeFile(join(directory, name), name);
  await writeFile(join(directory, `${prefix}.dmg.blockmap`), 'blockmap');
  await writeFile(join(directory, `${prefix}.zip.blockmap`), 'blockmap');
  await writeReleaseManifest(root, identity, 'mac', arch, directory, [
    ...names,
    `${prefix}.dmg.blockmap`,
    `${prefix}.zip.blockmap`,
  ]);
};

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'github-release-plan-'));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const load = async () => {
  const module = await import('../githubReleasePlan').catch(() => null);
  expect(module?.prepareGitHubReleaseUpload).toBeTypeOf('function');
  expect(module?.executeGitHubReleaseUpload).toBeTypeOf('function');
  expect(module?.assertCompleteGitHubReleasePlan).toBeTypeOf('function');
  expect(module?.assertProprietaryReleaseLicense).toBeTypeOf('function');
  if (!module) throw new Error('github_release_plan_missing');
  return module;
};

describe('GitHub release upload plan', () => {
  it('uses the desktop source repository as the default release target', async () => {
    const { DEFAULT_GITHUB_RELEASE_REPOSITORY } = await load();

    expect(DEFAULT_GITHUB_RELEASE_REPOSITORY).toBe(targetRepo);
  });

  it('includes installers and updater blockmaps from verified manifests', async () => {
    const { prepareGitHubReleaseUpload } = await load();
    await writeMacFixture();
    await writeWindowsFixture();

    const plan = await prepareGitHubReleaseUpload(
      root,
      identity,
      'all',
      targetRepo
    );

    expect(plan.repository).toBe(targetRepo);
    expect(plan.tag).toBe(identity.tag);
    expect(plan.assets.map(asset => asset.name)).toEqual([
      'ai-interviewer-v0.2.9-mac-arm64.dmg',
      'ai-interviewer-v0.2.9-mac-arm64.dmg.blockmap',
      'ai-interviewer-v0.2.9-mac-arm64.zip',
      'ai-interviewer-v0.2.9-mac-arm64.zip.blockmap',
      windowsExe,
      `${windowsExe}.blockmap`,
      'latest-mac.yml',
      'latest.yml',
    ]);
    expect(plan.assets.every(asset => asset.sha256.length === 64)).toBe(true);
    expect(plan.missing).toEqual(['Mac x64']);
    expect(plan.notes).not.toContain('此仓库仅分发安装包');
  });

  it('includes combined Mac and Windows updater feeds for all architectures', async () => {
    const { prepareGitHubReleaseUpload } = await load();
    await writeMacFixture('arm64');
    await writeMacFixture('x64');
    await writeWindowsFixture();

    const plan = await prepareGitHubReleaseUpload(
      root,
      identity,
      'all',
      targetRepo
    );

    const names = plan.assets.map(asset => asset.name);
    expect(names).toContain('latest-mac.yml');
    expect(names).toContain('latest.yml');
    const macFeedAsset = plan.assets.find(asset => asset.name === 'latest-mac.yml');
    const macFeed = parse(await readFile(macFeedAsset!.path, 'utf8'));
    expect(macFeed.version).toBe(identity.version);
    expect(macFeed.files.map((file: { url: string }) => file.url)).toEqual([
      'ai-interviewer-v0.2.9-mac-arm64.zip',
      'ai-interviewer-v0.2.9-mac-x64.zip',
    ]);
  });

  it('refuses to publish when any platform package is missing', async () => {
    const { prepareGitHubReleaseUpload, assertCompleteGitHubReleasePlan } =
      await load();
    await writeMacFixture('arm64');
    const plan = await prepareGitHubReleaseUpload(
      root,
      identity,
      'all',
      targetRepo
    );

    expect(() => assertCompleteGitHubReleasePlan(plan)).toThrow(
      'github_release_artifacts_incomplete'
    );
  });

  it('reports an empty plan without inventing artifacts', async () => {
    const { prepareGitHubReleaseUpload } = await load();
    const plan = await prepareGitHubReleaseUpload(
      root,
      identity,
      'all',
      targetRepo
    );

    expect(plan.assets).toEqual([]);
    expect(plan.missing).toEqual(['Mac arm64', 'Mac x64', 'Windows x64']);
  });

  it('rejects a changed installer after the release manifest was written', async () => {
    const { prepareGitHubReleaseUpload } = await load();
    await writeWindowsFixture();
    await writeFile(
      join(root, 'dist/windows-release-v0.2.9', windowsExe),
      'changed installer'
    );

    await expect(
      prepareGitHubReleaseUpload(root, identity, 'windows', targetRepo)
    ).rejects.toThrow('release_artifact_mismatch');
  });

  it('rejects an invalid target repository before planning uploads', async () => {
    const { prepareGitHubReleaseUpload } = await load();

    await expect(
      prepareGitHubReleaseUpload(root, identity, 'all', 'not-a-repository')
    ).rejects.toThrow('github_release_repository_invalid');
  });

  it('allows publishing packages to the desktop source repository', async () => {
    const { prepareGitHubReleaseUpload } = await load();
    await writeMacFixture();

    const plan = await prepareGitHubReleaseUpload(
      root,
      identity,
      'mac',
      targetRepo
    );

    expect(plan.repository).toBe(targetRepo);
    expect(plan.assets.map(asset => asset.name)).toEqual([
      'ai-interviewer-v0.2.9-mac-arm64.dmg',
      'ai-interviewer-v0.2.9-mac-arm64.dmg.blockmap',
      'ai-interviewer-v0.2.9-mac-arm64.zip',
      'ai-interviewer-v0.2.9-mac-arm64.zip.blockmap',
      'latest-mac.yml',
    ]);
  });

  it('requires proprietary package metadata instead of the MIT marker', async () => {
    const { assertProprietaryReleaseLicense } = await load();

    expect(() => assertProprietaryReleaseLicense('UNLICENSED')).not.toThrow();
    expect(() =>
      assertProprietaryReleaseLicense('SEE LICENSE IN EULA.md')
    ).not.toThrow();
    expect(() => assertProprietaryReleaseLicense('MIT')).toThrow(
      'github_release_proprietary_license_required'
    );
  });

  it('applies the existing OSS preflight to Windows feed metadata', async () => {
    const { prepareGitHubReleaseUpload } = await load();
    await writeWindowsFixture();
    const directory = join(root, 'dist/windows-release-v0.2.9');
    await writeFile(join(directory, 'latest.yml'), 'version: invalid\n');
    await writeReleaseManifest(
      root,
      identity,
      'windows',
      'x64',
      directory,
      windowsReleaseFiles(identity.version)
    );

    await expect(
      prepareGitHubReleaseUpload(root, identity, 'windows', targetRepo)
    ).rejects.toThrow('release_windows_feed_invalid');
  });

  it('creates a draft, uploads, verifies SHA-256 assets, then publishes', async () => {
    const { prepareGitHubReleaseUpload, executeGitHubReleaseUpload } =
      await load();
    await writeMacFixture();
    const plan = await prepareGitHubReleaseUpload(
      root,
      identity,
      'mac',
      targetRepo
    );
    const events: string[] = [];
    let release: {
      isDraft: boolean;
      assets: { name: string; size: number; digest: string }[];
    } | null = null;

    await executeGitHubReleaseUpload(plan, {
      getRelease: async () => release,
      createDraft: async () => {
        events.push('create');
        release = { isDraft: true, assets: [] };
      },
      uploadAsset: async (_tag, asset) => {
        events.push(`upload:${asset.name}`);
        release?.assets.push({
          name: asset.name,
          size: asset.size,
          digest: `sha256:${asset.sha256}`,
        });
      },
      publish: async () => {
        events.push('publish');
        if (release) release.isDraft = false;
      },
    });

    expect(events[0]).toBe('create');
    expect(events.at(-1)).toBe('publish');
    expect(events.filter(event => event.startsWith('upload:'))).toHaveLength(5);
  });

  it('does not overwrite a published asset with a different digest', async () => {
    const { prepareGitHubReleaseUpload, executeGitHubReleaseUpload } =
      await load();
    await writeMacFixture();
    const plan = await prepareGitHubReleaseUpload(
      root,
      identity,
      'mac',
      targetRepo
    );
    const createDraft = vi.fn();
    const uploadAsset = vi.fn();
    const firstAsset = plan.assets[0];

    await expect(
      executeGitHubReleaseUpload(plan, {
        getRelease: async () => ({
          isDraft: false,
          assets: [
            {
              name: firstAsset.name,
              size: firstAsset.size,
              digest: `sha256:${'0'.repeat(64)}`,
            },
          ],
        }),
        createDraft,
        uploadAsset,
        publish: vi.fn(),
      })
    ).rejects.toThrow('github_release_asset_conflict');

    expect(createDraft).not.toHaveBeenCalled();
    expect(uploadAsset).not.toHaveBeenCalled();
  });

  it('does not modify an already published matching release', async () => {
    const { prepareGitHubReleaseUpload, executeGitHubReleaseUpload } =
      await load();
    await writeMacFixture();
    const plan = await prepareGitHubReleaseUpload(
      root,
      identity,
      'mac',
      targetRepo
    );
    const matchingAssets = plan.assets.map(asset => ({
      name: asset.name,
      size: asset.size,
      digest: `sha256:${asset.sha256}`,
    }));
    const createDraft = vi.fn();
    const uploadAsset = vi.fn();
    const publish = vi.fn();

    await executeGitHubReleaseUpload(plan, {
      getRelease: async () => ({ isDraft: false, assets: matchingAssets }),
      createDraft,
      uploadAsset,
      publish,
    });

    expect(createDraft).not.toHaveBeenCalled();
    expect(uploadAsset).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
  });
});
