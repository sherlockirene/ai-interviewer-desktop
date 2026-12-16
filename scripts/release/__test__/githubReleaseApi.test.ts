import { describe, expect, it } from 'vitest';

const load = async () => {
  const module = await import('../githubReleaseApi').catch(() => null);
  expect(module?.findGitHubReleaseByTag).toBeTypeOf('function');
  if (!module) throw new Error('github_release_api_missing');
  return module;
};

describe('GitHub release API response', () => {
  it('finds draft releases and preserves asset digests', async () => {
    const { findGitHubReleaseByTag } = await load();

    expect(
      findGitHubReleaseByTag(
        [
          {
            tag_name: 'v0.2.17',
            draft: true,
            assets: [
              {
                name: 'ai-interviewer-v0.2.17-mac-arm64.dmg',
                size: 123,
                digest: `sha256:${'a'.repeat(64)}`,
              },
            ],
          },
        ],
        'v0.2.17'
      )
    ).toEqual({
      isDraft: true,
      assets: [
        {
          name: 'ai-interviewer-v0.2.17-mac-arm64.dmg',
          size: 123,
          digest: `sha256:${'a'.repeat(64)}`,
        },
      ],
    });
  });

  it('returns null when a tag has no release in the API list', async () => {
    const { findGitHubReleaseByTag } = await load();
    expect(findGitHubReleaseByTag([], 'v0.2.17')).toBeNull();
  });
});
