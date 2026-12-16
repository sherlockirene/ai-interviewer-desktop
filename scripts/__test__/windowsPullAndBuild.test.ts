// 一键打包的 Git 安全边界和失败短路，不执行真实网络或原生构建。
import { describe, expect, it, vi } from 'vitest';

const setup = (overrides: Record<string, string> = {}) => {
  const replies: Record<string, string> = {
    'git status --porcelain': '',
    'git symbolic-ref --short HEAD': 'codex/windows-test-channel',
    'git rev-list --count origin/codex/windows-test-channel..HEAD': '0',
    'git rev-parse HEAD': 'abc123456789',
    ...overrides,
  };
  const run = vi.fn(async (command: string, args: string[]) =>
    replies[[command, ...args].join(' ')] ?? ''
  );
  return { run, platform: 'win32', pnpmCli: 'C:/tools/pnpm.cjs',
    node: 'node', version: '0.2.8-rc.8', outputName: 'windows-local-unique',
    env: {} };
};

const load = async () => {
  const module = await import('../windowsPullAndBuild').catch(() => null);
  expect(module?.pullAndBuildWindows).toBeTypeOf('function');
  if (!module) throw new Error('one_click_builder_missing');
  return module;
};

describe('Windows pull and build', () => {
  it('pulls with fast-forward only before installing and packaging the exact commit', async () => {
    const { pullAndBuildWindows } = await load();
    const input = setup();
    await pullAndBuildWindows(input);
    const calls = input.run.mock.calls as unknown as [string, string[], NodeJS.ProcessEnv][];
    const pull = calls.findIndex(([, args]) => args[0] === 'pull');
    const install = calls.findIndex(([, args]) => args.includes('install'));
    expect(pull).toBeGreaterThan(-1);
    expect(calls[pull][1]).toEqual(['pull', '--ff-only', 'origin', 'codex/windows-test-channel']);
    expect(install).toBeGreaterThan(pull);
    expect(calls[install][1]).toEqual(['C:/tools/pnpm.cjs', 'install', '--frozen-lockfile', '--ignore-scripts']);
    expect(calls.at(-1)).toEqual(['node', ['C:/tools/pnpm.cjs', 'run', 'package:windows:release'], expect.objectContaining({
      GITHUB_SHA: 'abc123456789', WINDOWS_RELEASE_VERSION: '0.2.8-rc.8',
      WINDOWS_RELEASE_OUTPUT_NAME: 'windows-local-unique',
      API_BASE_URL: 'https://api.simpleloop.cn', WINDOWS_SIGNING_MODE: 'unsigned-rc',
    })]);
    expect(JSON.stringify(calls)).not.toMatch(/reset|checkout|--publish.*always|setup\.exe/);
  });

  it('refuses user changes before pulling or building', async () => {
    const { pullAndBuildWindows } = await load();
    const input = setup({ 'git status --porcelain': ' M src/main/index.ts\n?? notes.txt' });
    await expect(pullAndBuildWindows(input)).rejects.toThrow('windows_build_worktree_dirty');
    expect(input.run).toHaveBeenCalledTimes(1);
  });

  it('allows only the two known reproducible registry outputs without discarding them', async () => {
    const { pullAndBuildWindows } = await load();
    const input = setup({ 'git status --porcelain': ' M src/lib/ai/providers/__registry__/index.ts\n M src/shared/providers/generatedPluggableManifests.ts' });
    await expect(pullAndBuildWindows(input)).resolves.toBe('abc123456789');
  });

  it('refuses unpublished local commits rather than packaging them as remote latest', async () => {
    const { pullAndBuildWindows } = await load();
    const input = setup({ 'git rev-list --count origin/codex/windows-test-channel..HEAD': '1' });
    await expect(pullAndBuildWindows(input)).rejects.toThrow('windows_build_local_commits');
    expect(input.run.mock.calls.some(([, args]) => args.includes('install'))).toBe(false);
  });

  it('stops when pulling fails and never starts packaging', async () => {
    const { pullAndBuildWindows } = await load();
    const input = setup();
    input.run.mockImplementation(async (_command, args) => {
      if (args[0] === 'pull') throw new Error('pull_failed');
      if (args[0] === 'symbolic-ref') return 'codex/windows-test-channel';
      if (args[0] === 'rev-list') return '0';
      return '';
    });
    await expect(pullAndBuildWindows(input)).rejects.toThrow('pull_failed');
    expect(input.run.mock.calls.some(([, args]) => args.includes('package:windows:release'))).toBe(false);
  });

  it('refuses a non-Windows host before any command', async () => {
    const { pullAndBuildWindows } = await load();
    const input = { ...setup(), platform: 'darwin' };
    await expect(pullAndBuildWindows(input)).rejects.toThrow('windows_x64_builder_required');
    expect(input.run).not.toHaveBeenCalled();
  });
});
