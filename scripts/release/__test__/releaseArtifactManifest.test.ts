// 清单只允许当前 tag 的平台文件；摘要变更和路径逃逸必须阻断。
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

let root: string;
const identity = { version: '0.2.9', tag: 'v0.2.9', commit: 'a'.repeat(40), date: '2026-10-20', changes: ['a'], releases: [] };
const files = ['ai-interviewer-v0.2.9-mac-arm64.dmg', 'ai-interviewer-v0.2.9-mac-arm64.zip'];
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'release-manifest-'));
  await mkdir(join(root, 'dist/v0.2.9'), { recursive: true });
  for (const name of files) await writeFile(join(root, 'dist/v0.2.9', name), name);
});
afterEach(async () => { await rm(root, { recursive: true, force: true }); });
const load = async () => {
  const module = await import('../releaseArtifactManifest').catch(() => null);
  expect(module?.writeReleaseManifest).toBeTypeOf('function');
  if (!module) throw new Error('release_manifest_missing');
  return module;
};
describe('release artifact manifest', () => {
  it('records a portable directory and verifies actual files', async () => {
    const { writeReleaseManifest, readReleaseManifest } = await load();
    const result = await writeReleaseManifest(root, identity, 'mac', 'arm64', join(root, 'dist/v0.2.9'), files);
    expect(result.directory).toBe('v0.2.9');
    expect(result.files[0].sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(await readReleaseManifest(root, 'mac', 'arm64', identity)).toEqual(result);
    await writeFile(join(root, 'dist/v0.2.9', files[0]), 'tampered');
    await expect(readReleaseManifest(root, 'mac', 'arm64', identity)).rejects.toThrow('release_artifact_mismatch');
  });
  it('rejects non-artifacts and paths outside the owned dist', async () => {
    const { writeReleaseManifest } = await load();
    await expect(writeReleaseManifest(root, identity, 'mac', 'arm64', root, files)).rejects.toThrow('release_directory_invalid');
    await expect(writeReleaseManifest(root, identity, 'mac', 'arm64', join(root, 'dist/v0.2.9'), ['.env.release'])).rejects.toThrow('release_file_not_allowed');
  });
  it('verifies a received manifest before saving a trusted local receipt', async () => {
    const { writeReleaseManifest, verifyReleaseManifest } = await load();
    const manifest = await writeReleaseManifest(root, identity, 'mac', 'arm64', join(root, 'dist/v0.2.9'), files);
    expect(verifyReleaseManifest).toBeTypeOf('function');
    await expect(verifyReleaseManifest(root, manifest, identity, 'mac', 'arm64')).resolves.toEqual(manifest);
    await expect(verifyReleaseManifest(root, { ...manifest, commit: 'b'.repeat(40) }, identity, 'mac', 'arm64')).rejects.toThrow('release_manifest_identity_mismatch');
  });
});
