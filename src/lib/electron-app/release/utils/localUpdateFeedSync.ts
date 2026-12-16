// Syncs macOS update artifacts into a local generic feed directory.
import { copyFile, mkdir, readdir } from 'node:fs/promises';
import { join } from 'node:path';

type SyncLocalUpdateFeedInput = {
  distVersionDir: string;
  feedDir: string;
};

const isMacUpdateArtifact = (fileName: string): boolean =>
  fileName === 'latest-mac.yml' ||
  fileName.endsWith('-mac.zip') ||
  fileName.endsWith('-mac.zip.blockmap');

export const syncLocalUpdateFeed = async ({
  distVersionDir,
  feedDir,
}: SyncLocalUpdateFeedInput): Promise<void> => {
  const fileNames = await readdir(distVersionDir);
  const artifactNames = fileNames.filter(isMacUpdateArtifact);
  if (!artifactNames.includes('latest-mac.yml')) {
    throw new Error('latest-mac.yml not found in dist version directory');
  }

  await mkdir(feedDir, { recursive: true });
  for (const artifactName of artifactNames) {
    await copyFile(
      join(distVersionDir, artifactName),
      join(feedDir, artifactName)
    );
  }
};
