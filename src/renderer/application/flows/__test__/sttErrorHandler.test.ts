// Tests for SttErrorHandler.
import { describe, expect, it, vi } from 'vitest';
import { SttErrorHandler } from '../stt/sttErrorHandler';

const createDeps = () => ({
  getNotificationCapabilityContext: vi.fn<() => {
    domain: 'stt';
    providerId: string;
    providerDisplayName: string;
    serviceId: string;
    source: 'byok';
  }>(),
  getSttProviderId: vi.fn<() => string>(),
  getSttSessionMode: vi.fn<() => string>(),
  logger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
  notificationCenter: {
    notify: vi.fn(),
  },
  setProductStatusOverride: vi.fn(),
  setLastAutoTriggeredFinalText: vi.fn(),
  notify: vi.fn(),
  sttController: {
    stopListening: vi.fn().mockResolvedValue(undefined),
    setCommitInFlight: vi.fn(),
  },
  sttFacade: {
    stopListening: vi.fn().mockResolvedValue(undefined),
  },
  cancelStreamingSession: vi.fn().mockResolvedValue(undefined),
});

describe('SttErrorHandler - 10.12.3', () => {
  describe('handle - standard error handling', () => {
    it('publishes the terminal UI state before provider cleanup completes', async () => {
      const deps = createDeps();
      let releaseCleanup: (() => void) | undefined;
      const cleanup = new Promise<void>(resolve => {
        releaseCleanup = resolve;
      });
      deps.sttFacade.stopListening.mockReturnValue(cleanup);
      const handler = new SttErrorHandler(deps);

      const handling = handler.handle({ code: 'retryable' });
      for (let attempt = 0; attempt < 10; attempt += 1) {
        if (deps.sttFacade.stopListening.mock.calls.length > 0) {
          break;
        }
        await Promise.resolve();
      }

      expect(deps.sttFacade.stopListening).toHaveBeenCalledTimes(1);
      expect(deps.notify).toHaveBeenCalledTimes(1);

      releaseCleanup?.();
      await handling;
      expect(deps.notify).toHaveBeenCalledTimes(2);
    });

    it('keeps terminal cleanup going when provider cleanup is already terminal', async () => {
      const deps = createDeps();
      deps.sttFacade.stopListening.mockRejectedValueOnce({
        code: 'aborted',
        reason: 'session_already_terminal',
      });
      deps.cancelStreamingSession.mockRejectedValueOnce({
        code: 'aborted',
        reason: 'session_already_terminal',
      });
      const handler = new SttErrorHandler(deps);

      const result = await handler.handle({ code: 'retryable' });

      expect(result.action).toBe('notify_and_stop');
      expect(deps.cancelStreamingSession).toHaveBeenCalledTimes(1);
      expect(deps.setLastAutoTriggeredFinalText).toHaveBeenCalledWith(null);
      expect(deps.notify).toHaveBeenCalledTimes(2);
    });

    it('handles fatal error with correct status', async () => {
      const deps = createDeps();
      const handler = new SttErrorHandler(deps);

      const result = await handler.handle({ code: 'fatal' });

      expect(result.action).toBe('notify_and_stop');
      expect(result.productStatus).toBe('fatal_error');
      expect(deps.setProductStatusOverride).toHaveBeenCalledWith('fatal_error');
      expect(deps.sttController.stopListening).toHaveBeenCalledTimes(1);
      expect(deps.cancelStreamingSession).toHaveBeenCalledTimes(1);
      expect(deps.notify).toHaveBeenCalledTimes(2);
    });

    it('handles permission_denied error', async () => {
      const deps = createDeps();
      const handler = new SttErrorHandler(deps);

      const result = await handler.handle({ code: 'permission_denied' });

      expect(result.action).toBe('notify_and_stop');
      expect(result.productStatus).toBe('permission_denied');
      expect(deps.setProductStatusOverride).toHaveBeenCalledWith('permission_denied');
    });

    it('handles retryable error with default status', async () => {
      const deps = createDeps();
      const handler = new SttErrorHandler(deps);

      const result = await handler.handle({ code: 'network_error' });

      expect(result.action).toBe('notify_and_stop');
      expect(result.productStatus).toBe('retryable_error');
    });

    it('logs error details', async () => {
      const deps = createDeps();
      const handler = new SttErrorHandler(deps);
      deps.getSttProviderId.mockReturnValue('tencent-asr');
      deps.getSttSessionMode.mockReturnValue('sentence_window_commit');

      await handler.handle({
        code: 'permission_denied',
        reason: 'mic_denied',
        message: 'Mic access denied',
      });

      expect(deps.logger.warn).toHaveBeenCalledWith(
        'stt.runtime.error',
        expect.objectContaining({
          providerId: 'tencent-asr',
          sttMode: 'sentence_window_commit',
          code: 'permission_denied',
        })
      );
    });
  });

  describe('handle - empty_audio special handling', () => {
    it('keeps listening and only clears commit state for empty_audio', async () => {
      const deps = createDeps();
      const handler = new SttErrorHandler(deps);

      const result = await handler.handle({
        code: 'retryable',
        reason: 'empty_audio',
      });

      expect(result.action).toBe('stop_only');
      expect(deps.sttController.setCommitInFlight).toHaveBeenCalledWith(false);
      expect(deps.notify).toHaveBeenCalledTimes(1);
      expect(deps.sttController.stopListening).not.toHaveBeenCalled();
      expect(deps.cancelStreamingSession).not.toHaveBeenCalled();
      expect(deps.setProductStatusOverride).not.toHaveBeenCalled();
    });

    it('does not set product status for empty_audio', async () => {
      const deps = createDeps();
      const handler = new SttErrorHandler(deps);

      await handler.handle({ code: 'retryable', reason: 'empty_audio' });

      expect(deps.setProductStatusOverride).not.toHaveBeenCalled();
    });
  });

  describe('handle - device resource release on fatal error', () => {
    it('calls sttFacade.stopListening to release audio capture device for fatal error', async () => {
      const deps = createDeps();
      const handler = new SttErrorHandler(deps);

      await handler.handle({ code: 'fatal' });

      expect(deps.sttFacade.stopListening).toHaveBeenCalledTimes(1);
    });

    it('calls sttFacade.stopListening for permission_denied error', async () => {
      const deps = createDeps();
      const handler = new SttErrorHandler(deps);

      await handler.handle({ code: 'permission_denied', reason: 'mic_denied' });

      expect(deps.sttFacade.stopListening).toHaveBeenCalledTimes(1);
    });

    it('calls sttFacade.stopListening after sttController.stopListening and before cancelStreamingSession', async () => {
      const callOrder: string[] = [];
      const deps = createDeps();
      deps.sttController.stopListening = vi.fn().mockImplementation(async () => {
        callOrder.push('sttController.stopListening');
      });
      deps.sttFacade.stopListening = vi.fn().mockImplementation(async () => {
        callOrder.push('sttFacade.stopListening');
      });
      deps.cancelStreamingSession = vi.fn().mockImplementation(async () => {
        callOrder.push('cancelStreamingSession');
      });

      const handler = new SttErrorHandler(deps);
      await handler.handle({ code: 'fatal' });

      expect(callOrder).toEqual([
        'sttController.stopListening',
        'sttFacade.stopListening',
        'cancelStreamingSession',
      ]);
    });

    it('does NOT call sttFacade.stopListening for empty_audio (keeps listening)', async () => {
      const deps = createDeps();
      const handler = new SttErrorHandler(deps);

      await handler.handle({ code: 'retryable', reason: 'empty_audio' });

      expect(deps.sttFacade.stopListening).not.toHaveBeenCalled();
    });

  });

  describe('handle - stopListening must complete before cancel', () => {
    it('awaits stopListening before calling cancelStreamingSession for fatal error', async () => {
      const callOrder: string[] = [];
      const deps = createDeps();
      deps.sttController.stopListening = vi.fn().mockImplementation(async () => {
        callOrder.push('stopListening-start');
        await new Promise((r) => setTimeout(r, 10));
        callOrder.push('stopListening-end');
      });
      deps.cancelStreamingSession = vi.fn().mockImplementation(async () => {
        callOrder.push('cancelStreamingSession');
      });

      const handler = new SttErrorHandler(deps);
      await handler.handle({ code: 'fatal' });

      expect(callOrder).toEqual([
        'stopListening-start',
        'stopListening-end',
        'cancelStreamingSession',
      ]);
    });

    it('awaits stopListening before calling cancelStreamingSession for permission_denied', async () => {
      const callOrder: string[] = [];
      const deps = createDeps();
      deps.sttController.stopListening = vi.fn().mockImplementation(async () => {
        callOrder.push('stopListening-start');
        await new Promise((r) => setTimeout(r, 10));
        callOrder.push('stopListening-end');
      });
      deps.cancelStreamingSession = vi.fn().mockImplementation(async () => {
        callOrder.push('cancelStreamingSession');
      });

      const handler = new SttErrorHandler(deps);
      await handler.handle({ code: 'permission_denied', reason: 'mic_denied' });

      expect(callOrder).toEqual([
        'stopListening-start',
        'stopListening-end',
        'cancelStreamingSession',
      ]);
    });
  });

  describe('handle - notification emission', () => {
    it('emits notification for standard errors via shared pipeline', async () => {
      const deps = createDeps();
      const handler = new SttErrorHandler(deps);

      await handler.handle({ code: 'permission_denied', reason: 'speech_permission_denied' });

      // Shared pipeline produces specific notification with action buttons
      expect(deps.notificationCenter.notify).toHaveBeenCalledWith(
        expect.objectContaining({
          level: 'warning',
          code: 'permission_denied',
          reason: 'speech_permission_denied',
          action: expect.objectContaining({ id: 'request_stt_permission' }),
        })
      );
    });

    it('emits fallback notification for unmapped errors', async () => {
      const deps = createDeps();
      const handler = new SttErrorHandler(deps);

      await handler.handle({ code: 'fatal' });

      // Unmapped STT errors fall through to shared pipeline's fatal_unknown
      expect(deps.notificationCenter.notify).toHaveBeenCalledWith(
        expect.objectContaining({
          code: 'fatal_unknown',
        })
      );
    });

    it('does not emit notification for empty_audio', async () => {
      const deps = createDeps();
      const handler = new SttErrorHandler(deps);

      await handler.handle({ code: 'retryable', reason: 'empty_audio' });

      expect(deps.notificationCenter.notify).not.toHaveBeenCalled();
    });

  it('emits explicit message for server_pricing_misconfigured', async () => {
      const deps = createDeps();
      const handler = new SttErrorHandler(deps);

      await handler.handle({
        code: 'provider_not_configured',
        reason: 'server_pricing_misconfigured',
      });

      expect(deps.notificationCenter.notify).toHaveBeenCalledWith(
        expect.objectContaining({
          reason: 'server_pricing_misconfigured',
        })
      );
      // Also verify a message was emitted (exact text depends on i18n locale)
      const call = (deps.notificationCenter.notify as ReturnType<typeof vi.fn>).mock.calls[0][0];
      expect(call.message).toBeTruthy();
      expect(typeof call.message).toBe('string');
    });

    it('把活动 STT 冻结路由带入设置错误通知', async () => {
      const deps = createDeps();
      deps.getNotificationCapabilityContext.mockReturnValue({
        domain: 'stt',
        providerId: 'tencent-asr',
        providerDisplayName: '腾讯云 ASR',
        serviceId: 'tencent-streaming',
        source: 'byok',
      });
      const handler = new SttErrorHandler(deps);

      await handler.handle({
        code: 'retryable',
        reason: 'tencent_realtime_provider_4002',
      });

      expect(deps.notificationCenter.notify).toHaveBeenCalledWith(
        expect.objectContaining({
          action: expect.objectContaining({ id: 'open_settings' }),
          capabilityContext: {
            domain: 'stt',
            providerId: 'tencent-asr',
            providerDisplayName: '腾讯云 ASR',
            serviceId: 'tencent-streaming',
            source: 'byok',
            normalizedReason: 'tencent_realtime_provider_4002',
          },
        })
      );
    });
  });
});
