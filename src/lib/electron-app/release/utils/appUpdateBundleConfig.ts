// Embeds app-update.yml into packaged app resources for electron-updater.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import {
  getMacUpdateBaseUrl,
  type MacReleaseArch,
} from '../../../../../scripts/releaseArchitecture';

type EmbedAppUpdateBundleConfigInput = {
  appOutDir: string;
  productFilename: string;
  packageName: string;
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
  updateBaseUrl: string,
  packageName: string,
  arch: MacReleaseArch
): string =>
  [
    'provider: generic',
    `url: ${getMacUpdateBaseUrl(updateBaseUrl, arch)}`,
    `updaterCacheDirName: ${buildArchitectureUpdaterCacheDirName(packageName, arch)}`,
    '',
  ].join('\n');

export const embedAppUpdateBundleConfig = async ({
  appOutDir,
  productFilename,
  packageName,
  updateBaseUrl,
  arch,
}: EmbedAppUpdateBundleConfigInput): Promise<void> => {
  const normalizedUrl = updateBaseUrl?.trim();
  if (!normalizedUrl) {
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
    buildAppUpdateYaml(normalizedUrl, packageName, arch),
    'utf8'
  );
};
