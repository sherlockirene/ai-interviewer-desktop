// Unit tests for STT state sync subscriptions.
import { describe, expect, it, vi } from 'vitest';

import { createSttStateSync } from '../sttStateSync';

const createHandlers = () => {
  const stopPartial = vi.fn();
  const stopFinal = vi.fn();
  const stopError = vi.fn();
  const stopAudioEvidenceError = vi.fn();
  const stopLevel = vi.fn();

  return {
    handlers: {
      emitPartial: vi.fn(),
      emitFinal: vi.fn(),
      emitError: vi.fn(),
      emitAudioEvidenceError: vi.fn(),
      handlePartial: vi.fn().mockReturnValue(stopPartial),
      handleFinal: vi.fn().mockReturnValue(stopFinal),
      handleError: vi.fn().mockReturnValue(stopError),
      handleAudioEvidenceError: vi
        .fn()
        .mockReturnValue(stopAudioEvidenceError),
      handleLevel: vi.fn().mockReturnValue(stopLevel),
    },
    stops: {
      stopPartial,
      stopFinal,
      stopError,
      stopAudioEvidenceError,
      stopLevel,
    },
  };
};

describe('createSttStateSync', () => {
  it('所有 Provider 只绑定统一的文本和错误事件', () => {
    const { handlers, stops } = createHandlers();
    const sync = createSttStateSync(handlers);

    expect(handlers.handlePartial).not.toHaveBeenCalled();
    expect(handlers.handleFinal).not.toHaveBeenCalled();
    expect(handlers.handleError).not.toHaveBeenCalled();

    const unsubscribe = sync.onPartial(() => undefined);

    expect(handlers.handlePartial).toHaveBeenCalledTimes(1);
    expect(handlers.handleFinal).toHaveBeenCalledTimes(1);
    expect(handlers.handleError).toHaveBeenCalledTimes(1);
    expect(handlers.handleAudioEvidenceError).toHaveBeenCalledTimes(1);

    unsubscribe();

    expect(stops.stopPartial).toHaveBeenCalledTimes(1);
    expect(stops.stopFinal).toHaveBeenCalledTimes(1);
    expect(stops.stopError).toHaveBeenCalledTimes(1);
    expect(stops.stopAudioEvidenceError).toHaveBeenCalledTimes(1);
  });

  it('多个订阅共享一套通用绑定', () => {
    const { handlers, stops } = createHandlers();
    const sync = createSttStateSync(handlers);

    const unsubscribeFinal = sync.onFinal(() => undefined);
    const unsubscribeError = sync.onError(() => undefined);

    expect(handlers.handlePartial).toHaveBeenCalledTimes(1);
    expect(handlers.handleFinal).toHaveBeenCalledTimes(1);
    expect(handlers.handleError).toHaveBeenCalledTimes(1);
    expect(handlers.handleAudioEvidenceError).toHaveBeenCalledTimes(1);

    unsubscribeFinal();
    expect(stops.stopPartial).not.toHaveBeenCalled();
    unsubscribeError();
    expect(stops.stopPartial).toHaveBeenCalledTimes(1);
  });

  it('defers binding until listeners exist', () => {
    const { handlers } = createHandlers();
    const sync = createSttStateSync(handlers);

    expect(handlers.handlePartial).not.toHaveBeenCalled();

    const unsubscribe = sync.onError(() => undefined);

    expect(handlers.handlePartial).toHaveBeenCalledTimes(1);
    expect(handlers.handleFinal).toHaveBeenCalledTimes(1);
    expect(handlers.handleError).toHaveBeenCalledTimes(1);
    expect(handlers.handleAudioEvidenceError).toHaveBeenCalledTimes(1);

    unsubscribe();
  });

  it('绑定和解绑统一 level 事件', () => {
    const { handlers, stops } = createHandlers();
    const sync = createSttStateSync(handlers);

    const unsubscribe = sync.onLevel(() => undefined);
    expect(handlers.handleLevel).toHaveBeenCalledTimes(1);

    unsubscribe();
    expect(stops.stopLevel).toHaveBeenCalledTimes(1);
  });

  it('forwards optional speech activity from level payload', () => {
    const { handlers } = createHandlers();
    const sync = createSttStateSync(handlers);
    const levelListener = vi.fn();

    const unsubscribe = sync.onLevel(levelListener);
    const emitLevel = handlers.handleLevel.mock.calls[0]?.[0] as
      | ((payload: {
          level: number;
          bufferedSeconds: number;
          speechActive?: boolean;
        }) => void)
      | undefined;
    if (!emitLevel) {
      throw new Error('Level listener not bound');
    }
    emitLevel({
      level: 0.5,
      bufferedSeconds: 3,
      speechActive: false,
    });

    expect(levelListener).toHaveBeenCalledWith({
      level: 0.5,
      bufferedSeconds: 3,
      speechActive: false,
    });
    unsubscribe();
  });
});
