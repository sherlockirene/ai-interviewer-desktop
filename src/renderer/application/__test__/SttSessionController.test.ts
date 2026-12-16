// Unit tests for SttSessionController state transitions and updates.
import { describe, expect, it } from 'vitest';

import { SttSessionController } from '../controllers/SttSessionController';

describe('SttSessionController', () => {
  it('replaces macOS cumulative partial snapshots instead of appending rewrites', () => {
    const controller = new SttSessionController();
    controller.startListening();

    controller.setPartialText('每层时间关联', { replace: true });
    controller.setPartialText('每层时间关联关联信息', { replace: true });
    controller.setPartialText('每一层时间关联信息', { replace: true });

    expect(controller.getState().partialText).toBe('每一层时间关联信息');
  });
  it('starts listening from idle', () => {
    const controller = new SttSessionController();

    expect(controller.startListening()).toBe(true);
    expect(controller.getState()).toEqual({
      status: 'listening',
      questionDisplayMode: 'raw',
    });
  });

  it('tracks a start or stop operation separately from stable listening status', () => {
    const controller = new SttSessionController();

    expect(controller.setOperation('starting')).toBe(true);
    expect(controller.getState().operation).toBe('starting');
    expect(controller.setOperation('stopping')).toBe(true);
    expect(controller.setOperation('stopping')).toBe(false);
    expect(controller.setOperation('starting')).toBe(false);
    expect(controller.setOperation('idle')).toBe(true);

    controller.startListening();
    expect(controller.setOperation('stopping')).toBe(true);
    expect(controller.getState()).toMatchObject({
      status: 'listening',
      operation: 'stopping',
    });
  });

  it('clears an in-flight operation when the STT session is reset', () => {
    const controller = new SttSessionController();

    controller.setOperation('starting');
    controller.reset();

    expect(controller.getState().operation).toBeUndefined();
  });

  it('stops listening to idle', () => {
    const controller = new SttSessionController();

    controller.startListening();
    controller.setPartialText('Draft');
    controller.setFinalText('Final');
    expect(controller.stopListening()).toBe(true);
    expect(controller.getState()).toEqual({
      status: 'idle',
      questionDisplayMode: 'raw',
    });
  });

  it('resets buffered window seconds to zero when stopping', () => {
    const controller = new SttSessionController();

    controller.startListening();
    controller.setWindowDurationSec(60);
    controller.setWindowBufferedSec(24.3);
    controller.stopListening();

    expect(controller.getState()).toEqual({
      status: 'idle',
      questionDisplayMode: 'raw',
      windowDurationSec: 60,
      windowBufferedSec: 0,
    });
  });

  it('clears transcript data when stopping', () => {
    const controller = new SttSessionController();

    controller.startListening();
    controller.setPartialText('Draft');
    controller.setFinalText('Final transcript');
    controller.stopListening();

    expect(controller.getState()).toEqual({
      status: 'idle',
      questionDisplayMode: 'raw',
    });
  });

  it('updates partial and final text while listening', () => {
    const controller = new SttSessionController();

    controller.startListening();
    expect(controller.setPartialText('Draft')).toBe(true);
    expect(controller.getState()).toEqual({
      status: 'listening',
      partialText: 'Draft',
      questionDisplayMode: 'raw',
    });
    expect(controller.setFinalText('Final transcript')).toBe(true);
    expect(controller.getState()).toEqual({
      status: 'listening',
      partialText: undefined,
      finalText: 'Final transcript',
      questionDisplayMode: 'raw',
    });
  });

  it('appends already projected partial deltas into a buffer', () => {
    const controller = new SttSessionController();

    controller.startListening();
    controller.setPartialText('hello');
    expect(controller.getState()).toEqual({
      status: 'listening',
      partialText: 'hello',
      questionDisplayMode: 'raw',
    });

    controller.setPartialText(' world');
    expect(controller.getState()).toEqual({
      status: 'listening',
      partialText: 'hello world',
      questionDisplayMode: 'raw',
    });
  });

  it('replaces final transcripts with the latest result', () => {
    const controller = new SttSessionController();

    controller.startListening();
    controller.setFinalText('First');
    controller.setFinalText('Second');

    expect(controller.getState()).toEqual({
      status: 'listening',
      finalText: 'Second',
      questionDisplayMode: 'raw',
    });
  });

  it('keeps partial updates independent from last final', () => {
    const controller = new SttSessionController();

    controller.startListening();
    controller.setFinalText('Hello world');
    controller.setPartialText('Hello world again');

    expect(controller.getState()).toEqual({
      status: 'listening',
      partialText: 'Hello world again',
      finalText: 'Hello world',
      questionDisplayMode: 'raw',
    });
  });

  it('consumes an already projected final delta without a second overlap pass', () => {
    const controller = new SttSessionController();

    controller.startListening();
    controller.setFinalText('First');
    controller.setFinalText(' second');

    expect(controller.getState()).toEqual({
      status: 'listening',
      partialText: undefined,
      finalText: ' second',
      questionDisplayMode: 'raw',
    });
  });

  it('consumes already projected final text without removing its prefix', () => {
    const controller = new SttSessionController();

    controller.startListening();
    controller.setFinalText('First');
    controller.setFinalText('First second');

    expect(controller.getState().finalText).toBe('First second');
  });

  it('updates partial when it repeats the last final', () => {
    const controller = new SttSessionController();

    controller.startListening();
    controller.setFinalText('Repeat');
    controller.setPartialText('Repeat');

    expect(controller.getState()).toEqual({
      status: 'listening',
      partialText: 'Repeat',
      finalText: 'Repeat',
      questionDisplayMode: 'raw',
    });
  });

  it('ignores duplicate final updates after the last final segment', () => {
    const controller = new SttSessionController();

    controller.startListening();
    controller.setFinalText('Duplicate');
    controller.setFinalText('Duplicate');

    expect(controller.getState()).toEqual({
      status: 'listening',
      partialText: undefined,
      finalText: 'Duplicate',
      questionDisplayMode: 'raw',
    });
  });

  it('consumes provider cumulative final deltas without a second projection', () => {
    const controller = new SttSessionController();

    controller.startListening();
    controller.setFinalText('123');
    controller.setFinalText('456');
    controller.setFinalText('789');

    expect(controller.getState()).toEqual({
      status: 'listening',
      partialText: undefined,
      finalText: '789',
      questionDisplayMode: 'raw',
    });
  });

  it('appends delta partial updates into the buffer', () => {
    const controller = new SttSessionController();

    controller.startListening();
    controller.setPartialText('Hello');
    controller.setPartialText(' world');

    expect(controller.getState()).toEqual({
      status: 'listening',
      partialText: 'Hello world',
      questionDisplayMode: 'raw',
    });
  });

  it('replaces the buffer on rollback partial updates', () => {
    const controller = new SttSessionController();

    controller.startListening();
    controller.setPartialText('abcdef');
    controller.setPartialText('abc', { replace: true });

    expect(controller.getState()).toEqual({
      status: 'listening',
      partialText: 'abc',
      questionDisplayMode: 'raw',
    });
  });

  it('clears partial state on empty partial reset', () => {
    const controller = new SttSessionController();

    controller.startListening();
    controller.setPartialText('Hello');
    controller.setPartialText('');

    expect(controller.getState()).toEqual({
      status: 'listening',
      questionDisplayMode: 'raw',
    });
  });

  it('consumes a full final snapshot projected from a partial substring case', () => {
    const controller = new SttSessionController();

    controller.startListening();
    controller.setPartialText('Hello world again');
    controller.setFinalText('Hello world again');

    expect(controller.getState()).toEqual({
      status: 'listening',
      partialText: undefined,
      finalText: 'Hello world again',
      questionDisplayMode: 'raw',
    });
  });

  it('resets to idle without transcript data', () => {
    const controller = new SttSessionController();

    controller.startListening();
    controller.setPartialText('Draft');
    controller.reset();
    expect(controller.getState()).toEqual({
      status: 'idle',
      questionDisplayMode: 'raw',
    });
  });

  it('resets buffered window seconds to zero on reset', () => {
    const controller = new SttSessionController();

    controller.startListening();
    controller.setWindowDurationSec(60);
    controller.setWindowBufferedSec(23.4);
    controller.reset();

    expect(controller.getState()).toEqual({
      status: 'idle',
      questionDisplayMode: 'raw',
      windowDurationSec: 60,
      windowBufferedSec: 0,
    });
  });

  it('clears transcript without stopping listening', () => {
    const controller = new SttSessionController();

    controller.startListening();
    controller.setPartialText('Draft');
    controller.setFinalText('Final transcript');
    controller.setFormattedFinalText('Formatted transcript');
    controller.clearTranscript();

    expect(controller.getState()).toEqual({
      status: 'listening',
      questionDisplayMode: 'raw',
    });
  });

  it('clears buffered window seconds to zero when clearing transcript', () => {
    const controller = new SttSessionController();

    controller.startListening();
    controller.setWindowDurationSec(60);
    controller.setWindowBufferedSec(18.8);
    controller.clearTranscript();

    expect(controller.getState()).toEqual({
      status: 'listening',
      questionDisplayMode: 'raw',
      windowDurationSec: 60,
      windowBufferedSec: 0,
    });
  });

  it('rejects updates when not listening', () => {
    const controller = new SttSessionController();

    expect(controller.setPartialText('Draft')).toBe(false);
    expect(controller.setFinalText('Final transcript')).toBe(false);
    expect(controller.getState()).toEqual({
      status: 'idle',
      questionDisplayMode: 'raw',
    });
  });

  it('toggles between raw and formatted display modes', () => {
    const controller = new SttSessionController();

    controller.startListening();
    controller.setFinalText('Raw question');
    controller.setFormattedFinalText('Formatted question');

    expect(controller.getState().questionDisplayMode).toBe('raw');
    expect(controller.toggleQuestionDisplayMode()).toBe(true);
    expect(controller.getState().questionDisplayMode).toBe('formatted');
    expect(controller.toggleQuestionDisplayMode()).toBe(true);
    expect(controller.getState().questionDisplayMode).toBe('raw');
  });
});
