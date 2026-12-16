// Embeds app-update.yml into packaged app resources for electron-updater.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import {
  type MacReleaseArch,
  getMacUpdateBaseUrl,
} from '../../../../../scripts/releaseArchitecture';

type EmbedAppUpdateBundleConfigInput = {
  appOutDir: string;
  productFilename: string;
  packageName: string;
  provider?: 'github' | 'generic';
  updateBaseUrl?: string;
  arch: MacReleaseArch;
};

export const buildUpdaterCacheDirName = (packageName: string): string => {
  const normalizedPackageName = packageName.trim();
  if (!normalizedPackageName) {
    throw new Error('package name is required');
  }
  return `${normalizedPackageName.toLowerCase()}-updater`;
};

const buildArchitectureUpdaterCacheDirName = (
  packageName: string,
  arch: MacReleaseArch
): string => `${packageName.trim().toLowerCase()}-${arch}-updater`;

const buildAppUpdateYaml = (
  input: { provider: 'github' | 'generic'; updateBaseUrl?: string },
  packageName: string,
  arch: MacReleaseArch
): string => {
  const lines =
    input.provider === 'github'
      ? [
          'provider: github',
          'owner: sherlockirene',
          'repo: ai-interviewer-desktop',
          'releaseType: release',
        ]
      : [
          'provider: generic',
          `url: ${getMacUpdateBaseUrl(input.updateBaseUrl ?? '', arch)}`,
        ];
  lines.push(
    `updaterCacheDirName: ${buildArchitectureUpdaterCacheDirName(packageName, arch)}`,
    ''
  );
  return lines.join('\n');
};

export const embedAppUpdateBundleConfig = async ({
  appOutDir,
  productFilename,
  packageName,
  provider = 'github',
  updateBaseUrl,
  arch,
}: EmbedAppUpdateBundleConfigInput): Promise<void> => {
  const normalizedUrl = updateBaseUrl?.trim();
  if (provider === 'generic' && !normalizedUrl) {
    return;
  }

  const resourcesDir = join(
    appOutDir,
    `${productFilename}.app`,
    'Contents',
    'Resources'
  );
  await mkdir(resourcesDir, { recursive: true });
  await writeFile(
    join(resourcesDir, 'app-update.yml'),
    buildAppUpdateYaml(
      { provider, updateBaseUrl: normalizedUrl },
      packageName,
      arch
    ),
    'utf8'
  );
};
