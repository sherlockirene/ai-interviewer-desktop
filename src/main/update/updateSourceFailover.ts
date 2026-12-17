// Keep GitHub Releases authoritative and retry the same update through OSS.
import type { UpdateSource } from 'shared/update/types';

export type { UpdateSource } from 'shared/update/types';

export const GITHUB_UPDATE_FEED = {
  provider: 'github',
  owner: 'sherlockirene',
  repo: 'ai-interviewer-desktop',
  releaseType: 'release',
} as const;

export type UpdateFeedOptions =
  | typeof GITHUB_UPDATE_FEED
  | { provider: 'generic'; url: string };

export type UpdateSourceUpdater = {
  setFeedURL: (options: UpdateFeedOptions) => void;
  checkForUpdates: () => Promise<unknown>;
  downloadUpdate: () => Promise<unknown>;
};

export const resolveMacFallbackFeedUrl = (
  baseUrl: string,
  arch: 'arm64' | 'x64'
): string => {
  const base = baseUrl.replace(/\/+$/, '');
  return arch === 'x64' && !base.endsWith('/x64') ? `${base}/x64` : base;
};

const isUpdateAvailable = (value: unknown): boolean =>
  typeof value === 'object' &&
  value !== null &&
  'isUpdateAvailable' in value &&
  value.isUpdateAvailable === true;

/** Wraps electron-updater with a GitHub-first check and OSS retry. */
export const createUpdateSourceFailover = (input: {
  updater: UpdateSourceUpdater;
  fallbackFeedUrl?: string;
}) => {
  const fallbackFeedUrl = input.fallbackFeedUrl?.trim();
  let activeSource: UpdateSource = 'github';
  let lastCheckedSource: UpdateSource | undefined;

  const useGithub = () => {
    input.updater.setFeedURL(GITHUB_UPDATE_FEED);
    activeSource = 'github';
  };

  const useOss = () => {
    if (!fallbackFeedUrl) throw new Error('update_fallback_not_configured');
    input.updater.setFeedURL({ provider: 'generic', url: fallbackFeedUrl });
    activeSource = 'oss';
  };

  const checkForUpdates = async (
    preferredSource: UpdateSource = 'github'
  ): Promise<unknown> => {
    lastCheckedSource = preferredSource;
    if (!fallbackFeedUrl) return input.updater.checkForUpdates();

    if (preferredSource === 'oss') useOss();
    else useGithub();
    try {
      return await input.updater.checkForUpdates();
    } catch {
      if (preferredSource === 'oss') useGithub();
      else useOss();
      return input.updater.checkForUpdates();
    }
  };

  const downloadUpdate = async (
    preferredSource: UpdateSource = 'github'
  ): Promise<unknown> => {
    if (!fallbackFeedUrl) {
      return input.updater.downloadUpdate();
    }

    if (lastCheckedSource !== preferredSource) {
      const selectedFeedCheck = await checkForUpdates(preferredSource);
      if (!isUpdateAvailable(selectedFeedCheck)) {
        throw new Error('update_not_available_from_selected_source');
      }
    }

    if (activeSource === 'oss') return input.updater.downloadUpdate();

    try {
      return await input.updater.downloadUpdate();
    } catch (primaryError) {
      useOss();
      const fallbackCheck = await input.updater.checkForUpdates();
      if (!isUpdateAvailable(fallbackCheck)) throw primaryError;
      return input.updater.downloadUpdate();
    }
  };

  return {
    checkForUpdates,
    downloadUpdate,
    get activeSource() {
      return activeSource;
    },
    get fallbackFeedUrl() {
      return fallbackFeedUrl;
    },
  };
};

/** Resolves the immutable versioned DMG under the architecture's OSS feed. */
export const resolveMacFallbackArtifactUrl = (
  feedUrl: string | undefined,
  version: string,
  arch: 'arm64' | 'x64'
): string | null => {
  if (!feedUrl?.trim()) return null;
  const artifactName = `ai-interviewer-v${version}-mac-${arch}.dmg`;
  const path =
    arch === 'arm64'
      ? `../v${version}/${artifactName}`
      : `../../v${version}/${artifactName}`;
  return new URL(path, `${feedUrl.replace(/\/+$/, '')}/`).href;
};
