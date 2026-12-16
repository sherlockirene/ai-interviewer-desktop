// 上传当前 tag 对应的已校验安装包；凭据由 gh CLI 环境提供。
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { resolveGithubCliPath } from './githubCliPath';
import { findGitHubReleaseByTag } from './githubReleaseApi';
import {
  DEFAULT_GITHUB_RELEASE_OSS_BASE_URL,
  DEFAULT_GITHUB_RELEASE_REPOSITORY,
  type GitHubReleasePlan,
  type GitHubReleasePorts,
  assertCompleteGitHubReleasePlan,
  assertProprietaryReleaseLicense,
  executeGitHubReleaseUpload,
  prepareGitHubReleaseUpload,
} from './githubReleasePlan';
import { assertGitHubTagReleaseContext } from './releaseContext';
import { resolveReleaseIdentity } from './releaseIdentity';
import { loadReleaseEnvironment } from './releaseRuntime';
import type { UploadTarget } from './releaseUploadPlan';

const runGh = (args: string[]): string =>
  execFileSync(resolveGithubCliPath(), args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 300_000,
  }).trim();

const getReleasePorts = (repository: string): GitHubReleasePorts => {
  const getRelease: GitHubReleasePorts['getRelease'] = async tag => {
    try {
      const response = JSON.parse(
        runGh(['api', `repos/${repository}/releases?per_page=100`])
      );
      return findGitHubReleaseByTag(response, tag);
    } catch {
      throw new Error('github_release_api_failed');
    }
  };

  return {
    getRelease,
    createDraft: async (plan: GitHubReleasePlan) => {
      runGh([
        'release',
        'create',
        plan.tag,
        '--repo',
        plan.repository,
        '--draft',
        '--target',
        'main',
        '--title',
        plan.title,
        '--notes',
        plan.notes,
      ]);
    },
    uploadAsset: async (tag, asset, targetRepository) => {
      runGh(['release', 'upload', tag, asset.path, '--repo', targetRepository]);
    },
    publish: async (tag, targetRepository) => {
      runGh([
        'release',
        'edit',
        tag,
        '--repo',
        targetRepository,
        '--draft=false',
        '--latest',
      ]);
    },
  };
};

const main = async (): Promise<void> => {
  const root = process.cwd();
  loadReleaseEnvironment(root);
  const target = process.argv[2] ?? 'all';
  if (process.argv.length > 3 || !['all', 'mac', 'windows'].includes(target)) {
    throw new Error('github_release_target_invalid');
  }

  const packageJson = JSON.parse(
    readFileSync(resolve(root, 'package.json'), 'utf8')
  );
  assertProprietaryReleaseLicense(packageJson.license);
  const identity = resolveReleaseIdentity(root);
  const repository =
    process.env.GITHUB_RELEASE_REPOSITORY ?? DEFAULT_GITHUB_RELEASE_REPOSITORY;
  assertGitHubTagReleaseContext(identity.tag, repository);
  if (target !== 'all') throw new Error('release_all_platforms_required');
  const bucket = process.env.OSS_BUCKET ?? 'interviewer-oss-releases';
  const region = process.env.OSS_REGION ?? 'cn-hangzhou';
  const ossBaseUrl =
    process.env.OSS_BUCKET || process.env.OSS_REGION
      ? `https://${bucket}.oss-${region}.aliyuncs.com`
      : DEFAULT_GITHUB_RELEASE_OSS_BASE_URL;
  const plan = await prepareGitHubReleaseUpload(
    root,
    identity,
    target as UploadTarget,
    repository,
    ossBaseUrl
  );
  assertCompleteGitHubReleasePlan(plan);

  for (const platform of plan.missing)
    process.stdout.write(`未找到当前版本的 ${platform} 产物，已跳过。\n`);
  if (!plan.assets.length) {
    process.stdout.write(
      `当前版本 ${identity.tag} 没有可上传安装包，未连接 GitHub。\n`
    );
    return;
  }

  try {
    runGh(['auth', 'status', '--hostname', 'github.com']);
  } catch {
    throw new Error('github_release_auth_required');
  }

  process.stdout.write(
    `📦 上传 ${plan.assets.length} 个安装包到 ${repository} ${identity.tag}\n`
  );
  await executeGitHubReleaseUpload(plan, getReleasePorts(repository));
  process.stdout.write(
    `GitHub Release 已校验：https://github.com/${repository}/releases/tag/${identity.tag}\n`
  );
};

void main().catch(error => {
  const message = error instanceof Error ? error.message : '';
  process.stderr.write(
    `${/^github_release_[a-z_]+$/.test(message) || /^release_[a-z_]+$/.test(message) ? message : 'release_failed_check_command_output'}\n`
  );
  process.exitCode = 1;
});
