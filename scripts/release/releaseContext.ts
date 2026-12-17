// Production release uploads are limited to a pushed tag in the source repo.
export const PRODUCTION_RELEASE_REPOSITORY =
  'sherlockirene/ai-interviewer-desktop';
const OSS_RECOVERY_WORKFLOW_REF = `${PRODUCTION_RELEASE_REPOSITORY}/.github/workflows/retry-oss-release.yml@refs/heads/main`;

export const assertGitHubTagReleaseContext = (
  tag: string,
  repository: string,
  env: NodeJS.ProcessEnv = process.env
): void => {
  const isTagPush =
    env.GITHUB_EVENT_NAME === 'push' && env.GITHUB_REF === `refs/tags/${tag}`;
  const isOssRecovery =
    env.GITHUB_EVENT_NAME === 'workflow_dispatch' &&
    env.GITHUB_REF === 'refs/heads/main' &&
    env.GITHUB_WORKFLOW_REF === OSS_RECOVERY_WORKFLOW_REF &&
    env.RELEASE_RECOVERY_TAG === tag &&
    /^\d+$/.test(env.RELEASE_RECOVERY_SOURCE_RUN_ID ?? '');
  if (
    env.GITHUB_ACTIONS !== 'true' ||
    (!isTagPush && !isOssRecovery) ||
    env.GITHUB_REPOSITORY !== repository ||
    repository !== PRODUCTION_RELEASE_REPOSITORY
  ) {
    throw new Error('release_github_tag_ci_required');
  }
};
