// Mac 只传公开构建身份，远端使用独立临时源码，不切换开发目录。
import { windowsReleaseFiles } from './releaseArtifactManifest';
import type { ReleaseIdentity } from './releaseIdentity';

export const WINDOWS_UPDATE_BASE =
  'https://interviewer-oss-releases.oss-cn-hangzhou.aliyuncs.com/releases/windows/x64';
export const windowsOutputName = (identity: ReleaseIdentity): string =>
  `windows-release-v${identity.version}-${identity.commit.slice(0, 9)}`;

/** 主机和路径拒绝 shell 元字符，PowerShell 再通过 UTF-16 编码执行。 */
export const createWindowsRemotePlan = (
  identity: ReleaseIdentity,
  host: string,
  repository: string
) => {
  if (!/^[a-zA-Z0-9_.-]+@[a-zA-Z0-9][a-zA-Z0-9.-]*$/.test(host))
    throw new Error('release_ssh_host_invalid');
  if (
    !/^[A-Za-z]:[\\/][a-zA-Z0-9_ .\\/-]+$/.test(repository) ||
    repository.includes('..')
  )
    throw new Error('release_windows_repo_invalid');
  if (
    !/^\d+\.\d+\.\d+$/.test(identity.version) ||
    !/^[a-f0-9]{40}$/.test(identity.commit) ||
    identity.tag !== `v${identity.version}`
  )
    throw new Error('release_identity_invalid');
  const directory = windowsOutputName(identity);
  const bootstrap = `
$ErrorActionPreference = 'Stop'
Set-Location '${repository}'
$env:GOMAXPROCS = '2'
git fetch origin 'refs/tags/${identity.tag}:refs/tags/${identity.tag}'
if ($LASTEXITCODE -ne 0) { throw 'release_tag_fetch_failed' }
$commit = git rev-parse '${identity.tag}^{commit}'
if ($LASTEXITCODE -ne 0 -or $commit.Trim() -ne '${identity.commit}') { throw 'release_remote_tag_mismatch' }
$workspace = Join-Path ([IO.Path]::GetTempPath()) ('interviewer-release-' + [guid]::NewGuid().ToString('N'))
git worktree add --detach $workspace '${identity.commit}'
if ($LASTEXITCODE -ne 0) { throw 'release_worktree_create_failed' }
try {
  Set-Location $workspace
  pnpm install --frozen-lockfile --ignore-scripts
  if ($LASTEXITCODE -ne 0) { throw 'release_install_failed' }
  $env:RELEASE_EXPECTED_COMMIT = '${identity.commit}'
  $env:RELEASE_EXPORT_ROOT = '${repository}'
  pnpm release:windows
  if ($LASTEXITCODE -ne 0) { throw 'release_build_failed' }
} finally {
  Set-Location '${repository}'
  git worktree remove --force $workspace
  if ($LASTEXITCODE -ne 0) { Write-Warning 'release_temporary_worktree_cleanup_failed' }
}
`;
  return {
    host,
    repository,
    directory,
    bootstrap,
    files: windowsReleaseFiles(identity.version),
    remoteDist: `${repository.replaceAll('\\', '/')}/dist`,
  };
};
