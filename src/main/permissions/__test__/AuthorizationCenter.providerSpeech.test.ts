// Focused provider_speech lane tests for AuthorizationCenter.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { shell } from 'electron';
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
const originalAuthLogVerbose = process.env.AUTH_LOG_VERBOSE;

const setPlatform = (value: string) => {
  Object.defineProperty(process, 'platform', {
    value,
    configurable: true,
  });
};

describe('AuthorizationCenter provider_speech lane', () => {
  afterEach(() => {
    process.env.AUTH_LOG_VERBOSE = originalAuthLogVerbose;
    setPlatform(originalPlatform);
    vi.clearAllMocks();
  });

  it('does not write provider native mic status into the global bootstrap mic field', async () => {
    process.env.AUTH_LOG_VERBOSE = '0';
    const delegate = {
      getAuthorizationStatus: vi.fn().mockResolvedValue({
        microphone: 'authorized',
        speech: 'not_determined',
        micGranted: true,
        speechGranted: false,
      }),
      requestAuthorization: vi.fn(),
    };
    const center = new AuthorizationCenter(logger, delegate);

    await center.detect({ lane: 'provider_speech' });

    expect(logger.info).toHaveBeenCalledWith(
      'authorization.bootstrap_check',
      expect.objectContaining({
        platform: process.platform,
        triggerLane: 'provider_speech',
        microphonePermission: 'unavailable',
        speechRecognitionPermission: 'not_determined',
        globalMicCheck: 'not_checked',
        providerSpeechCheck: 'needs_attention',
        requiresAction: true,
      })
    );
  });

  it('detect returns ok when speech is authorized', async () => {
    const delegate = {
      getAuthorizationStatus: vi.fn().mockResolvedValue({
        microphone: 'authorized',
        speech: 'authorized',
        micGranted: true,
        speechGranted: true,
      }),
      requestAuthorization: vi.fn(),
    };
    const center = new AuthorizationCenter(logger, delegate);

    const result = await center.detect({ lane: 'provider_speech' });

    expect(result.resultCode).toBe('ok');
    expect(result.providerSpeech?.speechStatus).toBe('authorized');
    expect(result.recoveryActions).toEqual(['none']);
  });

  it('detect returns a native request action for not_determined speech', async () => {
    const delegate = {
      getAuthorizationStatus: vi.fn().mockResolvedValue({
        microphone: 'authorized',
        speech: 'not_determined',
        micGranted: true,
        speechGranted: false,
      }),
      requestAuthorization: vi.fn(),
    };
    const center = new AuthorizationCenter(logger, delegate);

    const result = await center.detect({ lane: 'provider_speech' });

    expect(result.resultCode).toBe('needs_attention');
    expect(result.providerSpeech?.speechStatus).toBe('not_determined');
    expect(result.providerSpeech?.recommendedAction).toBe('request');
    expect(result.recoveryActions).toEqual(['request', 'open_settings']);
  });

  it('authorize returns speech_settings_open_failed when settings cannot open', async () => {
    (shell.openExternal as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new Error('blocked')
    );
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
          speech: 'denied',
          micGranted: true,
          speechGranted: false,
        }),
      requestAuthorization: vi.fn().mockResolvedValue({
        microphone: 'authorized',
        speech: 'denied',
        micGranted: true,
        speechGranted: false,
      }),
    };

    const center = new AuthorizationCenter(logger, delegate);
    const result = await center.authorize({ lane: 'provider_speech' });

    expect(result.resultCode).toBe('speech_settings_open_failed');
    expect(result.ok).toBe(false);
    expect(result.recoveryActions).toEqual(['open_settings', 'retry']);
  });

  it('does not open settings after native authorization succeeds', async () => {
    const delegate = {
      getAuthorizationStatus: vi
        .fn()
        // 中文：首次检测尚未决定，原生授权后再次检测已授权。
        .mockResolvedValueOnce({
          microphone: 'authorized',
          speech: 'not_determined',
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

    expect(delegate.requestAuthorization).toHaveBeenCalledTimes(1);
    expect(shell.openExternal).not.toHaveBeenCalled();
    expect(result.resultCode).toBe('ok');
    expect(result.providerSpeech?.speechStatus).toBe('authorized');
    expect(result.actionPath).toEqual([
      'detect',
      'request_provider_speech',
      'detect_after_request',
    ]);
  });

  it.each([
    // 中文：已拒绝和受限状态都只能引导系统设置，不能重复调用原生弹框入口。
    'denied',
    'restricted',
  ] as const)('%s status opens settings without native request', async speech => {
    const delegate = {
      getAuthorizationStatus: vi
        .fn()
        .mockResolvedValueOnce({
          microphone: 'authorized',
          speech,
          micGranted: true,
          speechGranted: false,
        })
        .mockResolvedValueOnce({
          microphone: 'authorized',
          speech,
          micGranted: true,
          speechGranted: false,
        }),
      requestAuthorization: vi.fn(),
    };
    const center = new AuthorizationCenter(logger, delegate);

    const result = await center.authorize({ lane: 'provider_speech' });

    expect(delegate.requestAuthorization).not.toHaveBeenCalled();
    expect(shell.openExternal).toHaveBeenCalledTimes(1);
    expect(shell.openExternal).toHaveBeenCalledWith(
      'x-apple.systempreferences:com.apple.preference.security?Privacy_SpeechRecognition'
    );
    expect(result.providerSpeech?.speechStatus).toBe(speech);
    expect(result.resultCode).toBe('needs_attention');
  });

  it('detect returns helper unavailable when speech delegate missing', async () => {
    const center = new AuthorizationCenter(logger, null);

    const result = await center.detect({ lane: 'provider_speech' });

    expect(result.resultCode).toBe('speech_helper_unavailable');
    expect(result.recoveryActions).toEqual(['open_settings', 'retry']);
  });
});
