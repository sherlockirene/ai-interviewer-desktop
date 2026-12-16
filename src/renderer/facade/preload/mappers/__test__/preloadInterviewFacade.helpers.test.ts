import { describe, expect, it, vi } from 'vitest';
import type { SttEventBridge } from 'renderer/facade/stt/sttEventBridge';

import { createUnifiedSttEventBridge, normalizeStreamingError } from '../preloadInterviewFacade.helpers';

const createSource = () => ({
  onPartial: vi.fn((listener: (text: string) => void) => {
    listener('partial');
    return () => undefined;
  }),
  onFinal: vi.fn((listener: (text: string) => void) => {
    listener('final');
    return () => undefined;
  }),
  onError: vi.fn((listener: (error: { code: string }) => void) => {
    listener({ code: 'retryable' });
    return () => undefined;
  }),
});

describe('preloadInterviewFacade.helpers', () => {
  it('omits provider meta when selected stt provider is cleared', () => {
    const source = createSource();
    const listener = vi.fn();
    const bridge = createUnifiedSttEventBridge(source, () => null);

    bridge.onEvent(listener);

    expect(listener).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        kind: 'partial',
        text: 'partial',
        providerMeta: undefined,
      })
    );
    expect(listener).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        kind: 'final',
        text: 'final',
        providerMeta: undefined,
      })
    );
    expect(listener).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({
        kind: 'error',
        providerMeta: undefined,
      })
    );
  });

  it('保留云端分段身份到 Renderer 统一事件', () => {
    const segmentIdentity = Object.freeze({
      /** 中文：云端分段属于当前 STT 会话。 */
      sessionId: 'stt-session-1',
      /** 中文：测试云端当前交付第一个分段。 */
      segmentId: 1,
      /** 中文：测试云端当前交付第一次修订。 */
      revision: 1,
    });
    const source: SttEventBridge = {
      onPartial: listener => {
        listener('partial', undefined, undefined, segmentIdentity);
        return () => undefined;
      },
      onFinal: () => () => undefined,
      onError: () => () => undefined,
    };
    const listener = vi.fn();

    createUnifiedSttEventBridge(source, () => 'openai').onEvent(listener);

    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'partial',
        segmentIdentity,
      })
    );
  });

  describe('normalizeStreamingError', () => {
    it('preserves message from AppError with known code', () => {
      const result = normalizeStreamingError({
        code: 'retryable',
        message: 'OpenAI transcription failed',
      });

      expect(result).toEqual({
        type: 'error',
        error: {
          code: 'provider_error',
          message: 'OpenAI transcription failed',
          retryable: true,
          appCode: 'retryable',
        },
      });
    });

    it('preserves message from AppError with fatal code', () => {
      const result = normalizeStreamingError({
        code: 'fatal',
        message: 'Connection refused',
      });

      expect(result).toEqual({
        type: 'error',
        error: {
          code: 'provider_error',
          message: 'Connection refused',
          retryable: false,
          appCode: 'fatal',
        },
      });
    });

    it('falls back to code when message is missing', () => {
      const result = normalizeStreamingError({
        code: 'fatal',
      });

      expect(result).toEqual({
        type: 'error',
        error: {
          code: 'provider_error',
          message: 'fatal',
          retryable: false,
          appCode: 'fatal',
        },
      });
    });

    it('extracts message from Error instances', () => {
      const err = new Error('Network timeout');
      const result = normalizeStreamingError(err);

      expect(result).toEqual({
        type: 'error',
        error: {
          code: 'unknown',
          message: 'Network timeout',
        },
      });
    });

    it('handles string errors', () => {
      const result = normalizeStreamingError('something broke');

      expect(result).toEqual({
        type: 'error',
        error: {
          code: 'unknown',
          message: 'something broke',
        },
      });
    });
  });

  describe('createUnifiedSttEventBridge - error message preservation', () => {
    it('passes AppError message through onError without normalization', () => {
      // Batch mode: errors go through onError directly, NOT via normalizeStreamingError.
      // The AppError already has message from mapOpenAiError.
      const source = {
        onPartial: vi.fn(() => () => undefined),
        onFinal: vi.fn(() => () => undefined),
        onError: vi.fn((listener: (error: unknown) => void) => {
          listener({
            code: 'fatal',
            message: 'Connection refused',
          });
          return () => undefined;
        }),
      };
      const listener = vi.fn();
      const bridge = createUnifiedSttEventBridge(source, () => null);

      bridge.onEvent(listener);

      expect(listener).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'error',
          error: expect.objectContaining({
            code: 'fatal',
            message: 'Connection refused',
          }),
        })
      );
    });

    it('passes plain Error through onError preserving message', () => {
      const source = {
        onPartial: vi.fn(() => () => undefined),
        onFinal: vi.fn(() => () => undefined),
        onError: vi.fn((listener: (error: unknown) => void) => {
          listener(new Error('Network timeout'));
          return () => undefined;
        }),
      };
      const listener = vi.fn();
      const bridge = createUnifiedSttEventBridge(source, () => null);

      bridge.onEvent(listener);

      const call = listener.mock.calls[0][0];
      expect(call.kind).toBe('error');
      expect(call.error).toBeInstanceOf(Error);
      expect((call.error as Error).message).toBe('Network timeout');
    });
  });
});
