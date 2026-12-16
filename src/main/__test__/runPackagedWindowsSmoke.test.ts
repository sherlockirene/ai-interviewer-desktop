// 构建冒烟必须显式请求并与对应包身份一致，正常启动不执行检查或退出。
import { describe, expect, it, vi } from 'vitest';
import { rm } from 'node:fs/promises';
vi.mock('electron', () => ({ app: { exit: vi.fn() } }));
vi.mock('node:fs/promises', () => ({ rm: vi.fn() }));
const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() };
const load = async () => {
  const module = await import('../runPackagedWindowsSmoke').catch(() => null);
  expect(module?.runPackagedWindowsSmoke).toBeTypeOf('function');
  if (!module) throw new Error('packaged_smoke_router_missing');
  return module.runPackagedWindowsSmoke;
};

describe('packaged Windows smoke entry', () => {
  it('does nothing for a normal launch or a smoke flag with the wrong channel', async () => {
    const run = await load();
    const exit = vi.fn();
    const runner = vi.fn();
    expect(await run({ logger, hasTestIdentity: true, hasReleaseIdentity: false, argv: [], exit, runner })).toBe(false);
    expect(await run({ logger, hasTestIdentity: false, hasReleaseIdentity: true, argv: ['--windows-test-smoke'], exit, runner })).toBe(false);
    expect(exit).not.toHaveBeenCalled();
    expect(runner).not.toHaveBeenCalled();
  });

  it('uses isolated release ports and leaves locked profile cleanup to the parent builder after exit', async () => {
    const run = await load();
    const exit = vi.fn();
    const runner = vi.fn().mockResolvedValue({ ok: true });
    expect(await run({ logger, hasTestIdentity: false, hasReleaseIdentity: true, argv: ['--windows-native-smoke'], env: { WINDOWS_RELEASE_SMOKE_OUTPUT: '/tmp/report.json' }, resources: '/resources', exit, runner })).toBe(true);
    expect(runner).toHaveBeenCalledWith('/resources', '/tmp/report.json', logger, { http: 26333, grpc: 26334 });
    expect(rm).not.toHaveBeenCalled();
    expect(exit).toHaveBeenCalledWith(0);
  });

  it('fails a requested smoke with no output target instead of starting the application', async () => {
    const run = await load();
    const exit = vi.fn();
    const runner = vi.fn();
    expect(await run({ logger, hasTestIdentity: true, hasReleaseIdentity: false, argv: ['--windows-test-smoke'], env: {}, exit, runner })).toBe(true);
    expect(runner).not.toHaveBeenCalled();
    expect(exit).toHaveBeenCalledWith(1);
  });
});
