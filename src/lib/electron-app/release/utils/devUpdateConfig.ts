// Helpers for development-mode electron-updater configuration.
import { gt, valid } from 'semver';

import { buildUpdaterCacheDirName } from './appUpdateBundleConfig';
import { decrementPatchVersion } from '../modules/localUpdateSmoke';

export const buildDevAppUpdateConfig = (
  baseUrl: string,
  packageName: string
): string => {
  const trimmed = baseUrl.trim();
  if (!trimmed) {
    throw new Error('update base url is required');
  }
  return [
    'provider: generic',
    `url: ${trimmed}`,
    `updaterCacheDirName: ${buildUpdaterCacheDirName(packageName)}`,
    '',
  ].join('\n');
};

export const resolveDevUpdateAppVersion = (
  packageVersion: string,
  latestVersion?: string
): string => {
  if (latestVersion?.trim()) {
    const normalizedLatestVersion = latestVersion.trim();
    if (!valid(normalizedLatestVersion)) {
      throw new Error(`invalid latest version: ${latestVersion}`);
    }
    if (gt(normalizedLatestVersion, packageVersion)) {
      return packageVersion;
    }
  }
  return decrementPatchVersion(packageVersion);
};
