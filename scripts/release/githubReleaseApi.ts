// 将 GitHub Releases 列表响应转换为可校验的发布状态。
import type { GitHubRemoteRelease } from './githubReleasePlan';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** 从 Releases 列表中按 tag 查找，包括尚未公开的草稿 Release。 */
export const findGitHubReleaseByTag = (
  response: unknown,
  tag: string
): GitHubRemoteRelease | null => {
  if (!Array.isArray(response)) throw new Error('github_release_api_failed');

  const release = response.find(
    (item): item is Record<string, unknown> =>
      isRecord(item) && item.tag_name === tag
  );
  if (!release) return null;

  const assets = Array.isArray(release.assets) ? release.assets : [];
  return {
    isDraft: release.draft === true,
    assets: assets.map(asset => ({
      name: isRecord(asset) && typeof asset.name === 'string' ? asset.name : '',
      size: isRecord(asset) && typeof asset.size === 'number' ? asset.size : 0,
      digest:
        isRecord(asset) && typeof asset.digest === 'string'
          ? asset.digest
          : null,
    })),
  };
};
