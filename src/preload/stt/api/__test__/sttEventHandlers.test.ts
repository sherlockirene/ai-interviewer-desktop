import { describe, expect, it, vi } from 'vitest';

import { createSttEventHandlers } from '../sttEventHandlers';

describe('createSttEventHandlers', () => {
  it('一个 partial 订阅者失败时仍继续通知后续订阅者', () => {
    const handlers = createSttEventHandlers();
    const firstListener = vi.fn(() => {
      throw new Error('listener failed');
    });
    const secondListener = vi.fn();
    handlers.handlePartial(firstListener);
    handlers.handlePartial(secondListener);

    expect(() => handlers.emitPartial('partial text')).not.toThrow();
    expect(firstListener).toHaveBeenCalledWith('partial text');
    expect(secondListener).toHaveBeenCalledWith('partial text');
  });

  it('一个 final 订阅者失败时仍继续通知后续订阅者', () => {
    const handlers = createSttEventHandlers();
    const firstListener = vi.fn(() => {
      throw new Error('listener failed');
    });
    const secondListener = vi.fn();
    handlers.handleFinal(firstListener);
    handlers.handleFinal(secondListener);

    expect(() => handlers.emitFinal('final text')).not.toThrow();
    expect(firstListener).toHaveBeenCalledWith('final text');
    expect(secondListener).toHaveBeenCalledWith('final text');
  });

  it('错误、音频证据和音量订阅者失败时仍继续通知后续订阅者', () => {
    const handlers = createSttEventHandlers();
    const error = {
      /** 中文：测试用的公共可展示错误码。 */
      code: 'retryable' as const,
    };
    const level = {
      /** 中文：测试用的音频电平。 */
      level: 0.5,
      /** 中文：测试用的公共缓冲时长。 */
      bufferedSeconds: 1,
    };
    const failingErrorListener = vi.fn(() => {
      throw new Error('error listener failed');
    });
    const errorListener = vi.fn();
    const failingEvidenceListener = vi.fn(() => {
      throw new Error('evidence listener failed');
    });
    const evidenceListener = vi.fn();
    const failingLevelListener = vi.fn(() => {
      throw new Error('level listener failed');
    });
    const levelListener = vi.fn();
    handlers.handleError(failingErrorListener);
    handlers.handleError(errorListener);
    handlers.handleAudioEvidenceError(failingEvidenceListener);
    handlers.handleAudioEvidenceError(evidenceListener);
    handlers.handleLevel(failingLevelListener);
    handlers.handleLevel(levelListener);

    expect(() => handlers.emitError(error)).not.toThrow();
    expect(() => handlers.emitAudioEvidenceError(error)).not.toThrow();
    expect(() => handlers.emitLevel(level)).not.toThrow();
    expect(errorListener).toHaveBeenCalledWith(error);
    expect(evidenceListener).toHaveBeenCalledWith(error, undefined);
    expect(levelListener).toHaveBeenCalledWith(level);
  });
});
