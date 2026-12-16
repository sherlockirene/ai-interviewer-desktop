// 非 Mac 启动不得触发 Apple 原生模块装配。
import { describe, expect, it, vi } from 'vitest';

describe('platform speech registration', () => {
  it('does not invoke Apple registration on Windows', async () => {
    const module = await import('../stt/platformMacSpeech');
    const register = vi.fn(() => ({ ready: true }));
    expect(module.registerPlatformMacSpeech('win32', register)).toBeNull();
    expect(register).not.toHaveBeenCalled();
    expect(module.registerPlatformMacSpeech('darwin', register)).toEqual({ ready: true });
    expect(register).toHaveBeenCalledTimes(1);
  });
});
