// 跨主机构建只能使用已经确认的 tag，不切换现有开发分支、不传凭据。
import { describe, expect, it } from 'vitest';

const identity = { version: '0.2.9', tag: 'v0.2.9', commit: 'a'.repeat(40), date: '2026-10-20', changes: ['a'], releases: [] };
const load = async () => {
  const module = await import('../releaseWindowsPlan').catch(() => null);
  expect(module?.createWindowsRemotePlan).toBeTypeOf('function');
  if (!module) throw new Error('release_windows_plan_missing');
  return module;
};
describe('Windows release host plan', () => {
  it('uses an isolated exact-tag worktree and exports only release artifacts', async () => {
    const { createWindowsRemotePlan } = await load();
    const plan = createWindowsRemotePlan(identity, 'builder@windows-build-host', 'C:\\workspace\\ai-interviewer');
    expect(plan.bootstrap).toContain('worktree add --detach');
    expect(plan.bootstrap).toContain(identity.commit);
    expect(plan.bootstrap).toContain('refs/tags/v0.2.9');
    expect(plan.bootstrap).toContain('pnpm install --frozen-lockfile --ignore-scripts');
    expect(plan.bootstrap).not.toMatch(/reset --hard|git checkout|OSS_ACCESS_KEY|CSC_KEY_PASSWORD/);
    expect(plan.directory).toBe('windows-release-v0.2.9-aaaaaaaaa');
    expect(plan.files).toContain('latest.yml');
    expect(plan.files).not.toContain('.env.release');
  });
  it('rejects SSH argument injection and unsafe remote paths', async () => {
    const { createWindowsRemotePlan } = await load();
    expect(() => createWindowsRemotePlan(identity, '-oProxyCommand=bad', 'E:\\Dev\\repo')).toThrow('release_ssh_host_invalid');
    expect(() => createWindowsRemotePlan(identity, 'builder@windows-build-host', "E:\\Dev\\repo'; bad")).toThrow('release_windows_repo_invalid');
  });
});
