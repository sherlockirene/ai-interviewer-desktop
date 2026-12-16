// 版本、日志和已推送 tag 必须绑定同一个提交，不接收手工覆盖版本。
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

let root: string;
const sha = 'a'.repeat(40);
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'release-identity-'));
  await writeFile(join(root, 'package.json'), JSON.stringify({ version: '0.2.9' }));
  await writeFile(join(root, 'release-notes.json'), JSON.stringify([
    { version: '0.2.9', date: '2026-10-20', changes: ['a', 'b', 'c'] },
  ]));
});
afterEach(async () => { await rm(root, { recursive: true, force: true }); });
const git = (args: string[]) => {
  if (args[0] === 'status') return '';
  if (args[0] === 'merge-base') return '';
  if (args[0] === 'diff') return '';
  if (args[0] === 'show' && args[1] === 'v0.2.9:package.json')
    return JSON.stringify({ version: '0.2.9' });
  if (args[0] === 'ls-remote') return `${sha}\trefs/tags/v0.2.9^{}`;
  return sha;
};
const load = async () => {
  const module = await import('../releaseIdentity').catch(() => null);
  expect(module?.resolveReleaseIdentity).toBeTypeOf('function');
  if (!module) throw new Error('release_identity_missing');
  return module;
};
describe('tag release identity', () => {
  it('takes the ordinary version and notes from the version commit', async () => {
    const { resolveReleaseIdentity } = await load();
    expect(resolveReleaseIdentity(root, git)).toMatchObject({ version: '0.2.9', tag: 'v0.2.9', commit: sha, changes: ['a', 'b', 'c'] });
  });
  it('rejects an unpublished tag and HEAD beyond the version tag', async () => {
    const { resolveReleaseIdentity } = await load();
    expect(() => resolveReleaseIdentity(root, args => args[0] === 'ls-remote' ? '' : git(args))).toThrow('release_tag_not_pushed');
    expect(() => resolveReleaseIdentity(root, args => {
      if (args.join(' ') === 'rev-parse HEAD') return 'b'.repeat(40);
      if (args[0] === 'diff') return 'src/main/index.ts';
      return git(args);
    })).toThrow('release_head_not_tag');
  });
  it('allows clean release-tool-only commits after a published version tag', async () => {
    const { resolveReleaseIdentity } = await load();
    const head = 'b'.repeat(40);
    const identity = resolveReleaseIdentity(root, args => {
      if (args.join(' ') === 'rev-parse HEAD') return head;
      if (args[0] === 'diff') {
        return [
          'scripts/release/uploadRelease.ts',
          'scripts/release/__test__/releaseUploadPlan.test.ts',
          'README.md',
          'docs/DESKTOP_RELEASE.md',
          'docs/product/release-macos.md',
        ].join('\n');
      }
      return git(args);
    });
    expect(identity).toMatchObject({
      version: '0.2.9',
      tag: 'v0.2.9',
      commit: sha,
    });
  });
  it('allows only GitHub upload scripts in package.json after a version tag', async () => {
    const { resolveReleaseIdentity } = await load();
    const head = 'b'.repeat(40);
    await writeFile(
      join(root, 'package.json'),
      JSON.stringify({
        version: '0.2.9',
        scripts: {
          'release:upload-github': 'tsx scripts/release/uploadGithubRelease.ts all',
          'release:upload-github:mac': 'tsx scripts/release/uploadGithubRelease.ts mac',
          'release:upload-github:windows': 'tsx scripts/release/uploadGithubRelease.ts windows',
        },
      })
    );

    const identity = resolveReleaseIdentity(root, args => {
      if (args.join(' ') === 'rev-parse HEAD') return head;
      if (args[0] === 'diff') return 'package.json';
      return git(args);
    });

    expect(identity).toMatchObject({ version: '0.2.9', tag: 'v0.2.9' });
  });
  it('rejects package.json changes beyond GitHub upload scripts', async () => {
    const { resolveReleaseIdentity } = await load();
    const head = 'b'.repeat(40);
    await writeFile(
      join(root, 'package.json'),
      JSON.stringify({
        version: '0.2.9',
        scripts: {
          'release:upload-github': 'tsx scripts/release/uploadGithubRelease.ts all',
        },
        dependencies: { unexpected: '1.0.0' },
      })
    );

    expect(() =>
      resolveReleaseIdentity(root, args => {
        if (args.join(' ') === 'rev-parse HEAD') return head;
        if (args[0] === 'diff') return 'package.json';
        return git(args);
      })
    ).toThrow('release_head_not_tag');
  });
  it('rejects release-tool-only commits that are not descendants of the tag', async () => {
    const { resolveReleaseIdentity } = await load();
    expect(() => resolveReleaseIdentity(root, args => {
      if (args.join(' ') === 'rev-parse HEAD') return 'b'.repeat(40);
      if (args[0] === 'merge-base') throw new Error('not_an_ancestor');
      return git(args);
    })).toThrow('release_head_not_tag');
  });
  it('rejects unrelated documentation changes after a version tag', async () => {
    const { resolveReleaseIdentity } = await load();
    expect(() =>
      resolveReleaseIdentity(root, args => {
        if (args.join(' ') === 'rev-parse HEAD') return 'b'.repeat(40);
        if (args[0] === 'diff') return 'docs/product/overview.md';
        return git(args);
      })
    ).toThrow('release_head_not_tag');
  });
  it('rejects dirty source and missing release notes', async () => {
    const { resolveReleaseIdentity } = await load();
    expect(() => resolveReleaseIdentity(root, args => args[0] === 'status' ? ' M src/main/index.ts' : git(args))).toThrow('release_worktree_dirty');
    await writeFile(join(root, 'release-notes.json'), '[]');
    expect(() => resolveReleaseIdentity(root, git)).toThrow('release_notes_missing');
  });
});
