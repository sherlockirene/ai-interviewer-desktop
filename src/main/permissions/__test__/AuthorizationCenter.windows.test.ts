// Windows 麦克风权限与恢复动作必须来自系统状态，不能使用 macOS TCC 流程。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { shell, systemPreferences } from 'electron';
import { AuthorizationCenter } from '../AuthorizationCenter';

vi.mock('electron', () => ({
  shell: { openExternal: vi.fn().mockResolvedValue(undefined) },
  systemPreferences: {
    getMediaAccessStatus: vi.fn(),
    askForMediaAccess: vi.fn(),
  },
}));

const originalPlatform = process.platform;
const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() };

describe('Windows microphone authorization', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(shell.openExternal).mockResolvedValue(undefined);
    Object.defineProperty(process, 'platform', { value: 'win32', configurable: true });
  });

  afterEach(() => {
    Object.defineProperty(process, 'platform', { value: originalPlatform, configurable: true });
  });

  it('reads Windows system microphone access instead of reporting unsupported', async () => {
    vi.mocked(systemPreferences.getMediaAccessStatus).mockReturnValue('granted');
    const result = await new AuthorizationCenter(logger, null).detect({ lane: 'global_mic' });
    expect(result).toMatchObject({ ok: true, resultCode: 'ok', globalMic: { status: 'granted', needsAttention: false } });
    expect(systemPreferences.getMediaAccessStatus).toHaveBeenCalledWith('microphone');
  });

  it('preserves denied state and opens Windows microphone privacy settings', async () => {
    vi.mocked(systemPreferences.getMediaAccessStatus).mockReturnValue('denied');
    const result = await new AuthorizationCenter(logger, null).authorize({ lane: 'global_mic' });
    expect(result).toMatchObject({ ok: false, globalMic: { status: 'denied', needsAttention: true } });
    expect(shell.openExternal).toHaveBeenCalledWith('ms-settings:privacy-microphone');
    expect(systemPreferences.askForMediaAccess).not.toHaveBeenCalled();
  });

  it('never calls macOS-only askForMediaAccess for undetermined Windows access', async () => {
    vi.mocked(systemPreferences.getMediaAccessStatus).mockReturnValue('not-determined');
    await new AuthorizationCenter(logger, null).authorize({ lane: 'global_mic' });
    expect(systemPreferences.askForMediaAccess).not.toHaveBeenCalled();
    expect(shell.openExternal).toHaveBeenCalledWith('ms-settings:privacy-microphone');
  });

  it('does not open settings when Windows microphone access is already granted', async () => {
    vi.mocked(systemPreferences.getMediaAccessStatus).mockReturnValue('granted');
    expect((await new AuthorizationCenter(logger, null).authorize({ lane: 'global_mic' })).ok).toBe(true);
    expect(shell.openExternal).not.toHaveBeenCalled();
  });

  it('reports Windows settings launch failures without claiming access', async () => {
    vi.mocked(systemPreferences.getMediaAccessStatus).mockReturnValue('denied');
    vi.mocked(shell.openExternal).mockRejectedValue(new Error('settings_unavailable'));
    expect(await new AuthorizationCenter(logger, null).authorize({ lane: 'global_mic' })).toMatchObject({ ok: false, resultCode: 'mic_settings_open_failed' });
  });
});
