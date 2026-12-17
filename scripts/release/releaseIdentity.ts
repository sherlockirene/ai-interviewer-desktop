// 公开产物绑定已推送的版本 tag；允许干净的 tag 后发布工具提交。
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { valid } from 'semver';

export interface ReleaseNote {
  version: string;
  date: string;
  changes: string[];
}
export interface ReleaseIdentity extends ReleaseNote {
  tag: string;
  commit: string;
  releases: ReleaseNote[];
}
export type ReadGit = (args: string[]) => string;

const githubReleaseUploadScripts: Record<string, string> = {
  'release:upload-github': 'tsx scripts/release/uploadGithubRelease.ts all',
};
const releaseToolDocumentation = new Set([
  'README.md',
  'docs/DESKTOP_RELEASE.md',
  'docs/product/release-macos.md',
]);
const releaseRecoveryWorkflow = '.github/workflows/retry-oss-release.yml';
const releaseUploaderScript = 'scripts/upload-to-oss.mjs';
const releaseUploaderTest = 'scripts/__test__/upload-to-oss.test.ts';

/** package.json may add only the all-platform GitHub uploader after a tag. */
const isGithubReleaseScriptOnlyChange = (
  root: string,
  tag: string,
  readGit: ReadGit
): boolean => {
  let taggedPackage: Record<string, unknown>;
  let currentPackage: Record<string, unknown>;
  try {
    taggedPackage = JSON.parse(readGit(['show', `${tag}:package.json`]));
    currentPackage = JSON.parse(
      readFileSync(join(root, 'package.json'), 'utf8')
    );
  } catch {
    return false;
  }

  const withoutScripts = (packageJson: Record<string, unknown>) => {
    const result = { ...packageJson };
    result.scripts = undefined;
    return result;
  };
  if (
    JSON.stringify(withoutScripts(taggedPackage)) !==
    JSON.stringify(withoutScripts(currentPackage))
  ) {
    return false;
  }

  const taggedScripts =
    typeof taggedPackage.scripts === 'object' && taggedPackage.scripts !== null
      ? (taggedPackage.scripts as Record<string, unknown>)
      : {};
  const currentScripts =
    typeof currentPackage.scripts === 'object' &&
    currentPackage.scripts !== null
      ? (currentPackage.scripts as Record<string, unknown>)
      : {};

  if (
    Object.entries(taggedScripts).some(
      ([name, value]) => currentScripts[name] !== value
    )
  ) {
    return false;
  }

  const addedScripts = Object.entries(currentScripts).filter(
    ([name]) => !(name in taggedScripts)
  );
  return (
    addedScripts.length > 0 &&
    addedScripts.every(
      ([name, value]) => githubReleaseUploadScripts[name] === value
    )
  );
};

/** 检查版本源码与已推送 tag 一致，并读取该版本的发布日志。 */
export const resolveReleaseIdentity = (
  root: string,
  readGit: ReadGit = args =>
    execFileSync('git', args, {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 60_000,
    }).trimEnd()
): ReleaseIdentity => {
  const { version } = JSON.parse(
    readFileSync(join(root, 'package.json'), 'utf8')
  );
  if (typeof version !== 'string' || valid(version) !== version) {
    throw new Error('release_version_invalid');
  }
  const generated = new Set([
    ' M src/lib/ai/providers/__registry__/index.ts',
    ' M src/shared/providers/generatedPluggableManifests.ts',
  ]);
  if (
    readGit(['status', '--porcelain'])
      .split(/\r?\n/)
      .some(line => line && !generated.has(line))
  ) {
    throw new Error('release_worktree_dirty');
  }
  const tag = `v${version}`;
  let commit: string;
  try {
    commit = readGit(['rev-parse', `${tag}^{commit}`]).trim();
  } catch {
    throw new Error('release_tag_missing');
  }
  if (!/^[a-f0-9]{40}$/.test(commit)) throw new Error('release_tag_invalid');
  const head = readGit(['rev-parse', 'HEAD']).trim();
  if (head !== commit) {
    try {
      readGit(['merge-base', '--is-ancestor', tag, 'HEAD']);
    } catch {
      throw new Error('release_head_not_tag');
    }
    const changedFiles = readGit(['diff', '--name-only', `${tag}..HEAD`])
      .split(/\r?\n/)
      .filter(Boolean);
    const packageJsonAllowed =
      changedFiles.includes('package.json') &&
      isGithubReleaseScriptOnlyChange(root, tag, readGit);
    const releaseToolOnly =
      changedFiles.length > 0 &&
      changedFiles.every(
        path =>
          path.startsWith('scripts/release/') ||
          path === releaseRecoveryWorkflow ||
          path === releaseUploaderScript ||
          path === releaseUploaderTest ||
          releaseToolDocumentation.has(path) ||
          (path === 'package.json' && packageJsonAllowed)
      );
    if (!releaseToolOnly) throw new Error('release_head_not_tag');
  }
  const references = readGit([
    'ls-remote',
    '--tags',
    'origin',
    `refs/tags/${tag}`,
    `refs/tags/${tag}^{}`,
  ]);
  const refs = new Map(
    references
      .trim()
      .split(/\r?\n/)
      .map(line => {
        const [sha, ref] = line.split(/\s+/);
        return [ref, sha];
      })
  );
  if (
    (refs.get(`refs/tags/${tag}^{}`) ?? refs.get(`refs/tags/${tag}`)) !== commit
  ) {
    throw new Error('release_tag_not_pushed');
  }
  const raw = JSON.parse(
    readFileSync(join(root, 'release-notes.json'), 'utf8')
  );
  const releases: ReleaseNote[] = Array.isArray(raw)
    ? raw.filter(
        note =>
          typeof note?.version === 'string' &&
          typeof note.date === 'string' &&
          Array.isArray(note.changes) &&
          note.changes.every((change: unknown) => typeof change === 'string')
      )
    : [];
  const current = releases.find(note => note.version === version);
  if (!current || !current.changes.length)
    throw new Error('release_notes_missing');
  return { ...current, tag, commit, releases };
};
