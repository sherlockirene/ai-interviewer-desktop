// 可用平台上传先检查所有不可变对象，文件先于 feed/元数据。
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stringify, parse } from 'yaml';
import { windowsReleaseFiles, writeReleaseManifest } from '../releaseArtifactManifest';

let root: string;
const identity = { version: '0.2.9', tag: 'v0.2.9', commit: 'a'.repeat(40), date: '2026-10-20', changes: ['a', 'b'], releases: [{ version: '0.2.9', date: '2026-10-20', changes: ['a', 'b'] }] };
const base = 'https://releases.example.com';
const exe = 'ai-interviewer-v0.2.9-windows-x64-setup.exe';
const macNames = ['ai-interviewer-v0.2.9-mac-arm64.dmg', 'ai-interviewer-v0.2.9-mac-arm64.zip'];
const windowsFixture = async () => {
  const dir = join(root, 'dist/windows-release-v0.2.9');
  await mkdir(dir, { recursive: true });
  const sha512 = createHash('sha512').update('installer').digest('base64');
  const values: Record<string, string> = {
    [exe]: 'installer', [`${exe}.blockmap`]: 'blockmap',
    'latest.yml': stringify({ version: '0.2.9', files: [{ url: exe, sha512, size: 9 }], path: exe, sha512 }),
    'build.json': JSON.stringify({ channel: 'windows-release', version: '0.2.9', commit: identity.commit, apiBaseUrl: 'https://api.simpleloop.cn', updateBaseUrl: `${base}/releases/windows/x64`, signingMode: 'unsigned' }),
    'native-smoke.json': JSON.stringify({ ok: true, checks: { sqlite: 'passed', qdrant: 'passed', localStt: 'passed', cleanup: 'passed' } }),
    'SHA256SUMS.txt': `${createHash('sha256').update('installer').digest('hex')}  ${exe}\n`,
  };
  for (const [name, value] of Object.entries(values)) await writeFile(join(dir, name), value);
  await writeReleaseManifest(root, identity, 'windows', 'x64', dir, windowsReleaseFiles(identity.version));
};
const macFixture = async (arch: 'arm64' | 'x64' = 'arm64') => {
  const dir = join(root, 'dist/v0.2.9');
  await mkdir(dir, { recursive: true });
  const names = [`ai-interviewer-v0.2.9-mac-${arch}.dmg`, `ai-interviewer-v0.2.9-mac-${arch}.zip`];
  for (const name of names) await writeFile(join(dir, name), name);
  await writeReleaseManifest(root, identity, 'mac', arch, dir, names);
};
beforeEach(async () => { root = await mkdtemp(join(tmpdir(), 'release-upload-plan-')); });
afterEach(async () => { await rm(root, { recursive: true, force: true }); });
const load = async () => {
  const module = await import('../releaseUploadPlan').catch(() => null);
  expect(module?.prepareReleaseUpload).toBeTypeOf('function');
  if (!module) throw new Error('release_upload_plan_missing');
  return module;
};
describe('release upload plan', () => {
  it('uploads available current-version platforms and reports missing manifests', async () => {
    const { prepareReleaseUpload } = await load();
    await windowsFixture();
    const plan = await prepareReleaseUpload(root, identity, 'all', base);
    expect(plan.windows).toBeDefined();
    expect(plan.mac).toEqual([]);
    expect(plan.missing).toEqual(['Mac arm64', 'Mac x64']);
  });
  it('returns a no-op plan when no current-version manifests are available', async () => {
    const { prepareReleaseUpload, executeReleaseUpload } = await load();
    const plan = await prepareReleaseUpload(root, identity, 'all', base);
    expect(plan.windows).toBeUndefined();
    expect(plan.mac).toEqual([]);
    expect(plan.missing).toEqual(['Mac arm64', 'Mac x64', 'Windows x64']);
    const inspectObject = vi.fn();
    const putFile = vi.fn();
    const putText = vi.fn();
    const publishMac = vi.fn();
    await executeReleaseUpload(plan, { inspectObject, putFile, putText, publishMac });
    expect(inspectObject).not.toHaveBeenCalled();
    expect(putFile).not.toHaveBeenCalled();
    expect(putText).not.toHaveBeenCalled();
    expect(publishMac).not.toHaveBeenCalled();
  });
  it('refuses an incomplete all-platform OSS mirror plan', async () => {
    const { prepareReleaseUpload, assertCompleteReleaseUploadPlan } =
      await load();
    await windowsFixture();
    const plan = await prepareReleaseUpload(root, identity, 'all', base);

    expect(() => assertCompleteReleaseUploadPlan(plan)).toThrow(
      'release_artifacts_incomplete'
    );
  });
  it('rewrites the Windows feed paths but preserves the real SHA512 and version', async () => {
    const { prepareReleaseUpload } = await load();
    await windowsFixture();
    const plan = await prepareReleaseUpload(root, identity, 'windows', base);
    const feed = parse(plan.windows!.feed);
    expect(feed.files[0]).toMatchObject({ url: `v0.2.9/${exe}`, size: 9 });
    expect(feed.sha512).toBe(createHash('sha512').update('installer').digest('base64'));
    expect(plan.windows!.metadata).toMatchObject({ platform: 'windows', arch: 'x64', version: '0.2.9', signingMode: 'unsigned', status: 'preview', changelog: ['a', 'b'] });
  });
  it('rejects a different backend or malformed update hash even with a fresh manifest', async () => {
    const { prepareReleaseUpload } = await load();
    await windowsFixture();
    const dir = join(root, 'dist/windows-release-v0.2.9');
    await writeFile(join(dir, 'latest.yml'), stringify({ version: '0.2.9', files: [{ url: exe, sha512: 'bad', size: 9 }] }));
    await writeReleaseManifest(root, identity, 'windows', 'x64', dir, windowsReleaseFiles(identity.version));
    await expect(prepareReleaseUpload(root, identity, 'windows', base)).rejects.toThrow('release_windows_feed_invalid');
  });
  it('uploads all immutable Windows files before invoking Mac and publishing Windows pointers', async () => {
    const { prepareReleaseUpload, executeReleaseUpload } = await load();
    await windowsFixture();
    await macFixture();
    const plan = await prepareReleaseUpload(root, identity, 'all', base);
    const calls: string[] = [];
    await executeReleaseUpload(plan, {
      inspectObject: async () => ({ exists: false }),
      putFile: async key => { calls.push(key); },
      putText: async key => { calls.push(key); },
      publishMac: async () => { calls.push('mac'); },
    });
    expect(calls.at(-2)).toBe('releases/windows/x64/latest.yml');
    expect(calls.at(-1)).toBe('releases/metadata-windows-x64.json');
    expect(calls.indexOf('mac')).toBeGreaterThan(calls.indexOf(`releases/windows/x64/v0.2.9/${exe}`));
    expect(calls).toContain(`releases/v0.2.9/${macNames[1]}`);
    expect(calls.indexOf('mac')).toBeGreaterThan(calls.indexOf(`releases/v0.2.9/${macNames[1]}`));
    const publishMac = vi.fn();
    await expect(executeReleaseUpload(plan, {
      inspectObject: async () => ({ exists: false }),
      putFile: async () => { throw new Error('upload_failed'); },
      putText: vi.fn(), publishMac,
    })).rejects.toThrow('upload_failed');
    expect(publishMac).not.toHaveBeenCalled();
  });
  it('skips exact SHA-256 matches and uploads only missing immutable objects', async () => {
    const { prepareReleaseUpload, executeReleaseUpload } = await load();
    await windowsFixture();
    const plan = await prepareReleaseUpload(root, identity, 'windows', base);
    const files = plan.windows!.manifest.files.filter(file => file.name !== 'latest.yml');
    const first = files[0];
    const putFile = vi.fn();
    const putText = vi.fn();
    const events: string[] = [];
    await executeReleaseUpload(plan, {
      inspectObject: async key => {
        events.push(`head:${key}`);
        return key.endsWith(`/${first.name}`)
          ? { exists: true, sha256: first.sha256 }
          : { exists: false };
      },
      putFile: async (...args) => {
        events.push(`put:${args[0]}`);
        putFile(...args);
      },
      putText,
      publishMac: vi.fn(),
    });
    expect(putFile).toHaveBeenCalledTimes(files.length - 1);
    expect(putFile).not.toHaveBeenCalledWith(expect.stringContaining(first.name), expect.any(String), first.sha256);
    for (const file of files.filter(item => item.name !== first.name))
      expect(putFile).toHaveBeenCalledWith(
        `releases/windows/x64/v0.2.9/${file.name}`,
        expect.any(String),
        file.sha256
      );
    expect(events.slice(0, files.length).every(event => event.startsWith('head:'))).toBe(true);
    expect(putText).toHaveBeenCalledTimes(2);
  });
  it('fails closed before any writes if an existing object has no SHA-256 metadata', async () => {
    const { prepareReleaseUpload, executeReleaseUpload } = await load();
    await windowsFixture();
    const plan = await prepareReleaseUpload(root, identity, 'windows', base);
    const putFile = vi.fn();
    const putText = vi.fn();
    const publishMac = vi.fn();
    await expect(executeReleaseUpload(plan, {
      inspectObject: async () => ({ exists: true }),
      putFile,
      putText,
      publishMac,
    })).rejects.toThrow('release_remote_artifact_hash_missing');
    expect(putFile).not.toHaveBeenCalled();
    expect(putText).not.toHaveBeenCalled();
    expect(publishMac).not.toHaveBeenCalled();
  });
  it('fails closed before any writes if an existing object has a different SHA-256', async () => {
    const { prepareReleaseUpload, executeReleaseUpload } = await load();
    await windowsFixture();
    const plan = await prepareReleaseUpload(root, identity, 'windows', base);
    const putFile = vi.fn();
    const putText = vi.fn();
    await expect(executeReleaseUpload(plan, {
      inspectObject: async () => ({ exists: true, sha256: '0'.repeat(64) }),
      putFile,
      putText,
      publishMac: vi.fn(),
    })).rejects.toThrow('release_remote_artifact_conflict');
    expect(putFile).not.toHaveBeenCalled();
    expect(putText).not.toHaveBeenCalled();
  });
});
