import { copyFile, mkdir, readdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';

import packageJson from '../package.json' with { type: 'json' };

const feedDir = process.env.ELECTRON_UPDATE_FEED_DIR?.trim();

if (!feedDir) {
  process.stderr.write(
    'local update feed sync failed: missing ELECTRON_UPDATE_FEED_DIR\n'
  );
  process.exit(1);
}

const distVersionDir = resolve(`dist/v${packageJson.version}`);
const resolvedFeedDir = resolve(feedDir);
const fileNames = await readdir(distVersionDir);
const artifactNames = fileNames.filter(
  fileName =>
    fileName === 'latest-mac.yml' ||
    fileName.endsWith('-mac.zip') ||
    fileName.endsWith('-mac.zip.blockmap')
);

if (!artifactNames.includes('latest-mac.yml')) {
  process.stderr.write(
    'local update feed sync failed: latest-mac.yml not found in dist directory\n'
  );
  process.exit(1);
}

await mkdir(resolvedFeedDir, { recursive: true });
for (const artifactName of artifactNames) {
  await copyFile(
    join(distVersionDir, artifactName),
    join(resolvedFeedDir, artifactName)
  );
}

process.stdout.write('local update feed sync passed\n');
