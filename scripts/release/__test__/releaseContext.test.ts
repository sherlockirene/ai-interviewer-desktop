// Production upload commands must run only from this repository's pushed tag CI.
import { describe, expect, it } from 'vitest';
import { assertGitHubTagReleaseContext } from '../releaseContext';

const releaseEnvironment = {
  GITHUB_ACTIONS: 'true',
  GITHUB_EVENT_NAME: 'push',
  GITHUB_REF: 'refs/tags/v0.2.9',
  GITHUB_REPOSITORY: 'sherlockirene/ai-interviewer-desktop',
};

describe('GitHub tag release context', () => {
  it('accepts the exact public repository tag push from Actions', () => {
    expect(() =>
      assertGitHubTagReleaseContext(
        'v0.2.9',
        'sherlockirene/ai-interviewer-desktop',
        releaseEnvironment
      )
    ).not.toThrow();
  });

  it('accepts a recovery dispatch only from the dedicated main workflow', () => {
    expect(() =>
      assertGitHubTagReleaseContext(
        'v0.2.9',
        'sherlockirene/ai-interviewer-desktop',
        {
          ...releaseEnvironment,
          GITHUB_EVENT_NAME: 'workflow_dispatch',
          GITHUB_REF: 'refs/heads/main',
          GITHUB_WORKFLOW_REF:
            'sherlockirene/ai-interviewer-desktop/.github/workflows/retry-oss-release.yml@refs/heads/main',
          RELEASE_RECOVERY_TAG: 'v0.2.9',
          RELEASE_RECOVERY_SOURCE_RUN_ID: '49973244372',
        }
      )
    ).not.toThrow();
  });

  it.each([
    ['local command', { ...releaseEnvironment, GITHUB_ACTIONS: '' }],
    ['manual workflow', { ...releaseEnvironment, GITHUB_EVENT_NAME: 'workflow_dispatch' }],
    ['different tag', { ...releaseEnvironment, GITHUB_REF: 'refs/tags/v0.2.8' }],
    ['different repository', { ...releaseEnvironment, GITHUB_REPOSITORY: 'sherlockirene/ai-interviewer' }],
  ])('rejects a %s', (_label, environment) => {
    expect(() =>
      assertGitHubTagReleaseContext(
        'v0.2.9',
        'sherlockirene/ai-interviewer-desktop',
        environment
      )
    ).toThrow('release_github_tag_ci_required');
  });

  it.each([
    ['wrong ref', { GITHUB_REF: 'refs/heads/other' }],
    ['wrong workflow', { GITHUB_WORKFLOW_REF: 'owner/repo/.github/workflows/other.yml@refs/heads/main' }],
    ['wrong tag', { RELEASE_RECOVERY_TAG: 'v0.2.8' }],
    ['missing source run', { RELEASE_RECOVERY_SOURCE_RUN_ID: '' }],
  ])('rejects recovery with %s', (_label, overrides) => {
    expect(() =>
      assertGitHubTagReleaseContext(
        'v0.2.9',
        'sherlockirene/ai-interviewer-desktop',
        {
          ...releaseEnvironment,
          GITHUB_EVENT_NAME: 'workflow_dispatch',
          GITHUB_REF: 'refs/heads/main',
          GITHUB_WORKFLOW_REF:
            'sherlockirene/ai-interviewer-desktop/.github/workflows/retry-oss-release.yml@refs/heads/main',
          RELEASE_RECOVERY_TAG: 'v0.2.9',
          RELEASE_RECOVERY_SOURCE_RUN_ID: '49973244372',
          ...overrides,
        }
      )
    ).toThrow('release_github_tag_ci_required');
  });
});
