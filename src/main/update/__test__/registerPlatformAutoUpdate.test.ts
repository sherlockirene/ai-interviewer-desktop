// 平台路由保证 Windows 使用 NSIS，macOS 继续使用已验证的原更新器。
import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ mac: vi.fn(), windows: vi.fn() }));
vi.mock('../registerAutoUpdate', () => ({ registerAutoUpdate: mocks.mac }));
vi.mock('../registerWindowsAutoUpdate', () => ({ registerWindowsAutoUpdate: mocks.windows }));
const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() };

describe('platform auto-update registration', () => {
  beforeEach(() => vi.clearAllMocks());
  it('routes Windows to NSIS with cleanup, while macOS retains its existing registration', async () => {
    const module = await import('../registerPlatformAutoUpdate').catch(() => null);
    expect(module?.registerPlatformAutoUpdate).toBeTypeOf('function');
    if (!module) return;
    const beforeWindowsInstall = vi.fn();
    module.registerPlatformAutoUpdate({ logger, beforeWindowsInstall }, 'win32');
    expect(mocks.windows).toHaveBeenCalledWith({ logger, beforeInstall: beforeWindowsInstall });
    expect(mocks.mac).not.toHaveBeenCalled();
    module.registerPlatformAutoUpdate({ logger, beforeWindowsInstall }, 'darwin');
    expect(mocks.mac).toHaveBeenCalledWith({ logger });
  });
});
