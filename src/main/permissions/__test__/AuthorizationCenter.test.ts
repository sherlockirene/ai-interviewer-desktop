// Unit tests for lane-based AuthorizationCenter behavior.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { shell, systemPreferences } from 'electron';
import { AuthorizationCenter } from '../AuthorizationCenter';

vi.mock('electron', () => ({
  shell: {
    openExternal: vi.fn().mockResolvedValue(undefined),
  },
  systemPreferences: {
    getMediaAccessStatus: vi.fn().mockReturnValue('granted'),
    askForMediaAccess: vi.fn().mockResolvedValue(true),
  },
}));

const logger = {
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
  debug: vi.fn(),
} as const;

const originalPlatform = process.platform;

const setPlatform = (value: string) => {
  Object.defineProperty(process, 'platform', {
    value,
    configurable: true,
  });
};

describe('AuthorizationCenter', () => {
  it('Windows 屏幕采集不经过 macOS 权限门禁，真实能力仍待探针验证', async () => {
    setPlatform('win32');
    const result = await new AuthorizationCenter(logger, null).detect({
      lane: 'screen_capture',
    });
    expect(result.resultCode).toBe('ok');
    expect(result.screenCapture).toMatchObject({
      status: 'granted',
      capabilityAvailable: false,
      requiresManualSetup: false,
      observation: { effectiveStatus: 'checking' },
    });
    expect(systemPreferences.getMediaAccessStatus).not.toHaveBeenCalled();
  });

  it('Windows 屏幕授权不打开 Apple 系统设置', async () => {
    setPlatform('win32');
    const result = await new AuthorizationCenter(logger, null).authorize({
      lane: 'screen_capture',
    });
    expect(result.screenCapture?.status).toBe('granted');
    expect(shell.openExternal).not.toHaveBeenCalled();
  });
  afterEach(() => {
    setPlatform(originalPlatform);
    vi.clearAllMocks();
  });

  it('detects global mic denied status with attention required', async () => {
    (systemPreferences.getMediaAccessStatus as ReturnType<typeof vi.fn>)
      .mockReturnValueOnce('denied');
    const center = new AuthorizationCenter(logger, null);

    const result = await center.detect({ lane: 'global_mic' });

    expect(result.globalMic?.status).toBe('denied');
    expect(result.globalMic?.needsAttention).toBe(true);
    expect(result.ok).toBe(false);
  });

  it('authorizes global mic with request path when status is not_determined', async () => {
    (systemPreferences.getMediaAccessStatus as ReturnType<typeof vi.fn>)
      .mockReturnValueOnce('not-determined')
      .mockReturnValueOnce('granted');
    (systemPreferences.askForMediaAccess as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce(true);

    const center = new AuthorizationCenter(logger, null);
    const result = await center.authorize({ lane: 'global_mic' });

    expect(result.ok).toBe(true);
    expect(result.globalMic?.status).toBe('granted');
    expect(result.actionPath).toContain('request_microphone');
  });

  it('保留麦克风原生授权失败码，不被授权后的普通检测覆盖', async () => {
    (systemPreferences.getMediaAccessStatus as ReturnType<typeof vi.fn>)
      .mockReturnValueOnce('not-determined')
      .mockReturnValueOnce('denied');
    (systemPreferences.askForMediaAccess as ReturnType<typeof vi.fn>)
      .mockRejectedValueOnce(new Error('native microphone request failed'));

    const center = new AuthorizationCenter(logger, null);
    const result = await center.authorize({ lane: 'global_mic' });

    expect(result.resultCode).toBe('mic_request_failed');
    expect(result.ok).toBe(false);
    expect(result.globalMic?.status).toBe('denied');
    expect(logger.warn).toHaveBeenCalledWith(
      'authorization.global_mic.request_failed',
      expect.objectContaining({ requestId: expect.any(String) })
    );
  });

  it('keeps global mic based on app permission without reading native Speech mic status', async () => {
    (systemPreferences.getMediaAccessStatus as ReturnType<typeof vi.fn>)
      .mockReturnValueOnce('granted');

    const nativeStatus = {
      microphone: 'denied',
      speech: 'authorized',
      micGranted: false,
      speechGranted: true,
    };
    const delegate = {
      getAuthorizationStatus: vi.fn().mockResolvedValue(nativeStatus),
      requestAuthorization: vi.fn().mockResolvedValue(nativeStatus),
    };
    const center = new AuthorizationCenter(logger, delegate);

    const result = await center.detect({ lane: 'global_mic' });

    expect(result.globalMic?.status).toBe('granted');
    expect(result.globalMic?.needsAttention).toBe(false);
    expect(delegate.getAuthorizationStatus).not.toHaveBeenCalled();
  });

  it('authorizes provider speech through settings fallback after denial', async () => {
    const delegate = {
      getAuthorizationStatus: vi
        .fn()
        .mockResolvedValueOnce({
          microphone: 'authorized',
          speech: 'denied',
          micGranted: true,
          speechGranted: false,
        })
        .mockResolvedValueOnce({
          microphone: 'authorized',
          speech: 'authorized',
          micGranted: true,
          speechGranted: true,
        }),
      requestAuthorization: vi.fn().mockResolvedValue({
        microphone: 'authorized',
        speech: 'authorized',
        micGranted: true,
        speechGranted: true,
      }),
    };
    const center = new AuthorizationCenter(logger, delegate);

    const result = await center.authorize({ lane: 'provider_speech' });

    expect(delegate.requestAuthorization).not.toHaveBeenCalled();
    expect(shell.openExternal).toHaveBeenCalledTimes(1);
    expect(result.providerSpeech?.speechStatus).toBe('authorized');
  });

  it('保留 Speech 原生授权失败码，不被授权后的普通检测覆盖', async () => {
    const delegate = {
      getAuthorizationStatus: vi
        .fn()
        .mockResolvedValueOnce({
          microphone: 'authorized',
          speech: 'not_determined',
          micGranted: true,
          speechGranted: false,
        })
        .mockResolvedValueOnce({
          microphone: 'authorized',
          speech: 'denied',
          micGranted: true,
          speechGranted: false,
        }),
      requestAuthorization: vi
        .fn()
        .mockRejectedValueOnce(new Error('native speech request failed')),
    };
    const center = new AuthorizationCenter(logger, delegate);

    const result = await center.authorize({ lane: 'provider_speech' });

    expect(result.resultCode).toBe('speech_request_failed');
    expect(result.ok).toBe(false);
    expect(result.providerSpeech?.speechStatus).toBe('denied');
    expect(logger.warn).toHaveBeenCalledWith(
      'authorization.provider_speech.request_failed',
      expect.objectContaining({ requestId: expect.any(String) })
    );
  });

  it('returns unsupported_platform snapshot for global mic on non-darwin', async () => {
    setPlatform('linux');
    const center = new AuthorizationCenter(logger, null);

    const result = await center.detect({ lane: 'global_mic' });

    expect(result.resultCode).toBe('unsupported_platform');
    expect(result.ok).toBe(false);
    expect(result.globalMic?.needsAttention).toBe(false);
    expect(result.globalMic?.recommendedAction).toBe('none');
  });

  it('returns unsupported_platform snapshot for provider speech on non-darwin', async () => {
    setPlatform('linux');
    const center = new AuthorizationCenter(logger, null);

    const result = await center.detect({ lane: 'provider_speech' });

    expect(result.resultCode).toBe('unsupported_platform');
    expect(result.ok).toBe(false);
    expect(result.providerSpeech?.needsAttention).toBe(false);
    expect(result.providerSpeech?.recommendedAction).toBe('none');
  });

  it('保留屏幕权限的原始状态，并标记实际能力尚未验证', async () => {
    (systemPreferences.getMediaAccessStatus as ReturnType<typeof vi.fn>)
      .mockReturnValueOnce('granted');
    const center = new AuthorizationCenter(logger, null);

    const result = await center.detect({ lane: 'screen_capture' });

    expect(result.screenCapture?.observation).toMatchObject({
      permissionId: 'screen',
      rawStatus: 'granted',
      effectiveStatus: 'checking',
      evidence: 'system_status',
      action: 'retry',
    });
  });

  it('屏幕权限已授予但尚未验证来源时，外层也建议重新检测', async () => {
    (systemPreferences.getMediaAccessStatus as ReturnType<typeof vi.fn>)
      .mockReturnValueOnce('granted');
    const center = new AuthorizationCenter(logger, null);

    const result = await center.detect({ lane: 'screen_capture' });

    expect(result.screenCapture).toMatchObject({
      status: 'granted',
      recommendedAction: 'retry',
      requiresManualSetup: true,
    });
    expect(result.recoveryActions).toEqual(['none']);
  });

  it('原始屏幕检测明确区分系统权限和来源能力', async () => {
    (systemPreferences.getMediaAccessStatus as ReturnType<typeof vi.fn>)
      .mockReturnValueOnce('granted');
    const center = new AuthorizationCenter(logger, null);

    const result = await center.detect({ lane: 'screen_capture' });

    expect(result.screenCapture).toMatchObject({
      /** 中文：系统层权限已授予，但还没有运行实际来源能力探针。 */
      permissionGranted: true,
      /** 中文：未经过主动探针时不能宣称系统音频来源可用。 */
      capabilityAvailable: false,
    });
    expect(result.screenCapture?.source).toBeUndefined();
  });

  it('同一屏幕权限的并发授权请求只打开一次系统设置', async () => {
    (systemPreferences.getMediaAccessStatus as ReturnType<typeof vi.fn>)
      .mockReturnValue('denied');

    const first = centerForTest();
    const results = await Promise.all([
      first.authorize({ lane: 'screen_capture' }),
      first.authorize({ lane: 'screen_capture' }),
    ]);

    expect(shell.openExternal).toHaveBeenCalledTimes(1);
    expect(results[0]).toEqual(results[1]);
  });
});

const centerForTest = () => new AuthorizationCenter(logger, null);
