// 中文：验证开发档案与正式目录分离，且不在非开发启动时改写路径。
import { describe, expect, it, vi } from 'vitest';
import { initializeDevProfile } from '../devProfile';

describe('development profile', () => {
  it('assigns isolated paths for an explicitly selected development profile', () => {
    const app = { getPath: vi.fn(() => '/users/example/Application Support'), setPath: vi.fn() };
    const mkdir = vi.fn();
    initializeDevProfile(app, { INTERVIEWER_DEV_PROFILE: '1' }, mkdir);
    expect(app.setPath).toHaveBeenCalledWith('userData', '/users/example/Application Support/ai-interviewer-dev');
    expect(app.setPath).toHaveBeenCalledWith('sessionData', '/users/example/Application Support/ai-interviewer-dev/session');
  });
  it('does not affect production', () => {
    const app = { getPath: vi.fn(), setPath: vi.fn() };
    initializeDevProfile(app, {}, vi.fn());
    expect(app.setPath).not.toHaveBeenCalled();
  });
});
