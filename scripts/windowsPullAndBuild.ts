// Windows 本机拉取与构建编排；保留用户数据、工作区改动和已有安装包。
type RunCommand = (
  command: string,
  args: string[],
  env?: NodeJS.ProcessEnv
) => Promise<string>;

/** 只快进当前分支；任一命令失败立即停止，不安装、不启动或发布。 */
export const pullAndBuildWindows = async (input: {
  run: RunCommand;
  platform: string;
  pnpmCli: string;
  node: string;
  version: string;
  outputName: string;
  env: NodeJS.ProcessEnv;
}): Promise<string> => {
  if (input.platform !== 'win32') {
    throw new Error('windows_x64_builder_required');
  }
  const { run } = input;
  const status = await run('git', ['status', '--porcelain']);
  // 现有构建器会重新生成这两个文件；只允许内容修改，不删除或重置。
  const generated = new Set([
    ' M src/lib/ai/providers/__registry__/index.ts',
    ' M src/shared/providers/generatedPluggableManifests.ts',
  ]);
  if (status.split(/\r?\n/).some(line => line && !generated.has(line))) {
    throw new Error('windows_build_worktree_dirty');
  }
  const branch = (await run('git', ['symbolic-ref', '--short', 'HEAD'])).trim();
  if (!branch || branch.startsWith('-')) {
    throw new Error('windows_build_branch_required');
  }
  await run('git', ['fetch', 'origin', branch]);
  const ahead = (
    await run('git', ['rev-list', '--count', `origin/${branch}..HEAD`])
  ).trim();
  if (ahead !== '0') throw new Error('windows_build_local_commits');
  await run('git', ['pull', '--ff-only', 'origin', branch]);
  const commit = (await run('git', ['rev-parse', 'HEAD'])).trim();
  const env = {
    ...input.env,
    WINDOWS_RELEASE_VERSION: input.version,
    WINDOWS_RELEASE_OUTPUT_NAME: input.outputName,
    GITHUB_SHA: commit,
    API_BASE_URL: 'https://api.simpleloop.cn',
    WINDOWS_UPDATE_BASE_URL:
      'https://interviewer-oss-releases.oss-cn-hangzhou.aliyuncs.com/releases/windows/x64',
    WINDOWS_SIGNING_MODE: 'unsigned-rc',
  };
  await run(
    input.node,
    [input.pnpmCli, 'install', '--frozen-lockfile', '--ignore-scripts'],
    env
  );
  await run(input.node, [input.pnpmCli, 'run', 'package:windows:release'], env);
  return commit;
};
