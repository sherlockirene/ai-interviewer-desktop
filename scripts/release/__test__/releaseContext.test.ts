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
});
