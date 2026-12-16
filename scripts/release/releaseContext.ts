// Production release uploads are limited to a pushed tag in the source repo.
export const PRODUCTION_RELEASE_REPOSITORY =
  'sherlockirene/ai-interviewer-desktop';

export const assertGitHubTagReleaseContext = (
  tag: string,
  repository: string,
  env: NodeJS.ProcessEnv = process.env
): void => {
  if (
    env.GITHUB_ACTIONS !== 'true' ||
    env.GITHUB_EVENT_NAME !== 'push' ||
    env.GITHUB_REF !== `refs/tags/${tag}` ||
    env.GITHUB_REPOSITORY !== repository ||
    repository !== PRODUCTION_RELEASE_REPOSITORY
  ) {
    throw new Error('release_github_tag_ci_required');
  }
};
