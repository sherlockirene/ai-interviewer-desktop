// Merge architecture feeds so one public GitHub Release updates both Mac builds.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { type ReleaseManifest, digestFile } from './releaseArtifactManifest';
import type { ReleaseIdentity } from './releaseIdentity';

export interface MacUpdateFeedAsset {
  name: 'latest-mac.yml';
  path: string;
  size: number;
  sha256: string;
}

/** Builds one deterministic metadata file from the verified architecture ZIPs. */
export const writeCombinedMacUpdateFeed = async (
  root: string,
  identity: ReleaseIdentity,
  manifests: ReleaseManifest[]
): Promise<MacUpdateFeedAsset> => {
  const files: {
    url: string;
    sha512: string;
    size: number;
  }[] = [];

  for (const arch of ['arm64', 'x64'] as const) {
    const manifest = manifests.find(
      item => item.platform === 'mac' && item.arch === arch
    );
    if (!manifest) continue;
    const zip = manifest.files.find(file => file.name.endsWith('.zip'));
    if (!zip) throw new Error('github_release_mac_zip_missing');
    const zipPath = join(root, 'dist', manifest.directory, zip.name);
    files.push({
      url: zip.name,
      sha512: await digestFile(zipPath, 'sha512', 'base64'),
      size: zip.size,
    });
  }

  if (files.length === 0) throw new Error('github_release_mac_zip_missing');
  const firstFile = files[0];
  const content = stringify({
    version: identity.version,
    files,
    path: firstFile.url,
    sha512: firstFile.sha512,
    releaseDate: new Date(`${identity.date}T00:00:00.000Z`).toISOString(),
  });
  const directory = join(root, 'dist', 'github-release');
  const path = join(directory, 'latest-mac.yml');
  await mkdir(directory, { recursive: true });
  await writeFile(path, content, 'utf8');
  return {
    name: 'latest-mac.yml',
    path,
    size: Buffer.byteLength(content),
    sha256: await digestFile(path),
  };
};
