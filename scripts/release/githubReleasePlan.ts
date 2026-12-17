// 仅将通过发布清单校验的安装包放入公开 GitHub Release。
import { join } from 'node:path';
import { writeCombinedMacUpdateFeed } from './macUpdateFeed';
import type { ReleaseManifest } from './releaseArtifactManifest';
import { PRODUCTION_RELEASE_REPOSITORY } from './releaseContext';
import type { ReleaseIdentity } from './releaseIdentity';
import { type UploadTarget, prepareReleaseUpload } from './releaseUploadPlan';

export const DEFAULT_GITHUB_RELEASE_REPOSITORY = PRODUCTION_RELEASE_REPOSITORY;
export const DEFAULT_GITHUB_RELEASE_OSS_BASE_URL =
  'https://interviewer-oss-releases.oss-cn-hangzhou.aliyuncs.com';

export interface GitHubReleaseAssetPlan {
  name: string;
  path: string;
  size: number;
  sha256: string;
}

export interface GitHubReleasePlan {
  repository: string;
  tag: string;
  title: string;
  notes: string;
  assets: GitHubReleaseAssetPlan[];
  missing: string[];
}

export interface GitHubRemoteAsset {
  name: string;
  size: number;
  digest?: string | null;
}

export interface GitHubRemoteRelease {
  isDraft: boolean;
  assets: GitHubRemoteAsset[];
}

export interface GitHubReleasePorts {
  getRelease: (tag: string) => Promise<GitHubRemoteRelease | null>;
  createDraft: (plan: GitHubReleasePlan) => Promise<void>;
  uploadAsset: (
    tag: string,
    asset: GitHubReleaseAssetPlan,
    repository: string
  ) => Promise<void>;
  publish: (tag: string, repository: string) => Promise<void>;
}

const isReleaseRepository = (value: string): boolean =>
  /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(value);

/** 公开发布必须使用当前专有软件元数据，拒绝 MIT 或未确定标记。 */
export const assertProprietaryReleaseLicense = (license: unknown): void => {
  if (license !== 'UNLICENSED' && license !== 'SEE LICENSE IN EULA.md')
    throw new Error('github_release_proprietary_license_required');
};

const assetsFromManifest = (
  root: string,
  manifest: ReleaseManifest,
  include: (name: string) => boolean
): GitHubReleaseAssetPlan[] =>
  manifest.files
    .filter(file => include(file.name))
    .map(file => ({
      name: file.name,
      path: join(root, 'dist', manifest.directory, file.name),
      size: file.size,
      sha256: file.sha256,
    }));

const releaseNotes = (identity: ReleaseIdentity): string =>
  [
    `# 面试舱 ${identity.tag}`,
    '',
    `发布日期：${identity.date}`,
    '',
    '## 更新内容',
    ...identity.changes.map(change => `- ${change}`),
  ].join('\n');

/** 按当前已推送 tag 的发布清单选择 Mac DMG/ZIP 与 Windows 安装器。 */
export const prepareGitHubReleaseUpload = async (
  root: string,
  identity: ReleaseIdentity,
  target: UploadTarget,
  repository: string,
  ossBaseUrl = DEFAULT_GITHUB_RELEASE_OSS_BASE_URL
): Promise<GitHubReleasePlan> => {
  if (!isReleaseRepository(repository))
    throw new Error('github_release_repository_invalid');
  if (!['all', 'mac', 'windows'].includes(target))
    throw new Error('github_release_target_invalid');

  const sourcePlan = await prepareReleaseUpload(
    root,
    identity,
    target,
    ossBaseUrl
  );
  const assets = sourcePlan.mac.flatMap(manifest =>
    assetsFromManifest(
      root,
      manifest,
      name =>
        name.endsWith('.dmg') ||
        name.endsWith('.zip') ||
        name.endsWith('.blockmap')
    )
  );
  if (sourcePlan.mac.length > 0) {
    assets.push(
      await writeCombinedMacUpdateFeed(root, identity, sourcePlan.mac)
    );
  }
  if (sourcePlan.windows)
    assets.push(
      ...assetsFromManifest(
        root,
        sourcePlan.windows.manifest,
        name =>
          name.endsWith('-setup.exe') ||
          name.endsWith('.blockmap') ||
          name === 'latest.yml'
      )
    );
  assets.sort((left, right) => left.name.localeCompare(right.name));

  return {
    repository,
    tag: identity.tag,
    title: `面试舱 ${identity.tag}`,
    notes: releaseNotes(identity),
    assets,
    missing: sourcePlan.missing,
  };
};

/** Requires a full update-capable release for the production all-platform path. */
export const assertCompleteGitHubReleasePlan = (
  plan: GitHubReleasePlan
): void => {
  const requiredFeeds = ['latest-mac.yml', 'latest.yml'];
  if (
    plan.missing.length > 0 ||
    !plan.assets.some(asset => asset.name.includes('-mac-arm64.dmg')) ||
    !plan.assets.some(asset => asset.name.includes('-mac-x64.dmg')) ||
    !plan.assets.some(asset => asset.name.endsWith('-setup.exe')) ||
    requiredFeeds.some(name => !plan.assets.some(asset => asset.name === name))
  ) {
    throw new Error('github_release_artifacts_incomplete');
  }
};

const verifiedRemoteAssets = (
  plan: GitHubReleasePlan,
  release: GitHubRemoteRelease
): GitHubReleaseAssetPlan[] => {
  const remote = new Map(release.assets.map(asset => [asset.name, asset]));
  const missing: GitHubReleaseAssetPlan[] = [];
  for (const asset of plan.assets) {
    const uploaded = remote.get(asset.name);
    if (!uploaded) {
      missing.push(asset);
      continue;
    }
    if (!uploaded.digest)
      throw new Error('github_release_asset_digest_missing');
    if (
      uploaded.size !== asset.size ||
      uploaded.digest.toLowerCase() !== `sha256:${asset.sha256}`.toLowerCase()
    ) {
      throw new Error('github_release_asset_conflict');
    }
  }
  return missing;
};

/** 新 Release 先保持草稿；上传并复核全部摘要后才公开。 */
export const executeGitHubReleaseUpload = async (
  plan: GitHubReleasePlan,
  ports: GitHubReleasePorts
): Promise<void> => {
  if (!plan.assets.length) return;

  let release = await ports.getRelease(plan.tag);
  if (!release) {
    await ports.createDraft(plan);
    release = await ports.getRelease(plan.tag);
    if (!release?.isDraft) throw new Error('github_release_draft_not_found');
  }

  const missing = verifiedRemoteAssets(plan, release);
  if (!release.isDraft && missing.length)
    throw new Error('github_release_published_assets_missing');

  await missing.reduce<Promise<void>>(
    (uploading, asset) =>
      uploading.then(() => ports.uploadAsset(plan.tag, asset, plan.repository)),
    Promise.resolve()
  );

  release = await ports.getRelease(plan.tag);
  if (!release || verifiedRemoteAssets(plan, release).length)
    throw new Error('github_release_assets_unverified');

  if (!release.isDraft) return;
  await ports.publish(plan.tag, plan.repository);
  release = await ports.getRelease(plan.tag);
  if (!release || release.isDraft || verifiedRemoteAssets(plan, release).length)
    throw new Error('github_release_publish_unverified');
};
