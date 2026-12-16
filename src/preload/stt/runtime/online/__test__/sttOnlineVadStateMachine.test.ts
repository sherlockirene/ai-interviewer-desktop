import { describe, expect, it } from 'vitest';
import {
  createSttOnlineVadStateMachine,
  type OnlineVadFrame,
} from '../vadStateMachine';

const feedFrames = (
  frames: OnlineVadFrame[],
  machine: ReturnType<typeof createSttOnlineVadStateMachine>
) => {
  const segments: Array<{ startMs: number; endMs: number; durationMs: number }> =
    [];
  for (const frame of frames) {
    segments.push(...machine.process(frame));
  }
  return segments;
};

describe('vadStateMachine', () => {
  it('applies pre-roll on speech start', () => {
    const machine = createSttOnlineVadStateMachine({
      minSpeechMs: 120,
      hangoverMs: 120,
      frameMs: 20,
      preRollMs: 40,
    } as any);

    const segments = feedFrames(
      [
        { tsMs: 0, speechActive: false },
        { tsMs: 20, speechActive: false },
        { tsMs: 40, speechActive: true },
        { tsMs: 60, speechActive: true },
        { tsMs: 80, speechActive: false },
        { tsMs: 120, speechActive: false },
        { tsMs: 220, speechActive: false },
      ],
      machine
    );

    expect(segments).toHaveLength(1);
    expect(segments[0]?.startMs).toBe(0);
  });

  it('emits one segment after speech exits hangover window', () => {
    const machine = createSttOnlineVadStateMachine({
      minSpeechMs: 120,
      hangoverMs: 120,
      frameMs: 20,
    });

    const segments = feedFrames(
      [
        { tsMs: 0, speechActive: false },
        { tsMs: 20, speechActive: true },
        { tsMs: 40, speechActive: true },
        { tsMs: 60, speechActive: true },
        { tsMs: 80, speechActive: false },
        { tsMs: 120, speechActive: false },
        { tsMs: 200, speechActive: false },
      ],
      machine
    );

    expect(segments).toHaveLength(1);
    expect(segments[0]).toEqual({
      startMs: 20,
      endMs: 180,
      durationMs: 160,
    });
  });

  it('filters too-short speech segments', () => {
    const machine = createSttOnlineVadStateMachine({
      minSpeechMs: 300,
      hangoverMs: 100,
      frameMs: 20,
    });

    const segments = feedFrames(
      [
        { tsMs: 0, speechActive: true },
        { tsMs: 20, speechActive: true },
        { tsMs: 40, speechActive: false },
        { tsMs: 80, speechActive: false },
        { tsMs: 140, speechActive: false },
      ],
      machine
    );

    expect(segments).toHaveLength(0);
  });

  it('does not emit segments during continuous silence', () => {
    const machine = createSttOnlineVadStateMachine({
      minSpeechMs: 200,
      hangoverMs: 120,
      frameMs: 20,
    });

    const segments = feedFrames(
      Array.from({ length: 20 }, (_, index) => ({
        tsMs: index * 20,
        speechActive: false,
      })),
      machine
    );

    expect(segments).toHaveLength(0);
  });

  it('keeps active segment state when config changes', () => {
    const machine = createSttOnlineVadStateMachine({
      minSpeechMs: 200,
      hangoverMs: 120,
      frameMs: 20,
    });

    feedFrames(
      [
        { tsMs: 0, speechActive: true },
        { tsMs: 20, speechActive: true },
        { tsMs: 40, speechActive: true },
      ],
      machine
    );

    machine.updateConfig({
      minSpeechMs: 200,
      hangoverMs: 220,
      frameMs: 20,
    });

    const state = machine.snapshot();
    expect(state.mode).toBe('in_speech');

    const afterChangeSegments = feedFrames(
      [
        { tsMs: 60, speechActive: false },
        { tsMs: 100, speechActive: false },
        { tsMs: 240, speechActive: false },
        { tsMs: 320, speechActive: false },
      ],
      machine
    );
    expect(afterChangeSegments).toHaveLength(1);
  });

  it('honors configured hangover value', () => {
    const shortHangoverMachine = createSttOnlineVadStateMachine({
      minSpeechMs: 120,
      hangoverMs: 120,
      frameMs: 20,
    });
    const longHangoverMachine = createSttOnlineVadStateMachine({
      minSpeechMs: 120,
      hangoverMs: 320,
      frameMs: 20,
    });

    const frames = [
      { tsMs: 0, speechActive: true },
      { tsMs: 20, speechActive: true },
      { tsMs: 40, speechActive: true },
      { tsMs: 80, speechActive: false },
      { tsMs: 200, speechActive: false },
      { tsMs: 500, speechActive: false },
    ];
    const shortSegments = feedFrames(frames, shortHangoverMachine);
    const longSegments = feedFrames(frames, longHangoverMachine);

    expect(shortSegments).toHaveLength(1);
    expect(longSegments).toHaveLength(1);
    expect((longSegments[0]?.endMs ?? 0) - (shortSegments[0]?.endMs ?? 0)).toBe(
      200
    );
  });

  it('merges neighboring speech bursts when silence gap is short', () => {
    const machine = createSttOnlineVadStateMachine({
      minSpeechMs: 80,
      hangoverMs: 60,
      frameMs: 20,
      mergeGapMs: 200,
    } as any);

    const segments = feedFrames(
      [
        { tsMs: 0, speechActive: true },
        { tsMs: 20, speechActive: true },
        { tsMs: 40, speechActive: false },
        { tsMs: 120, speechActive: false },
        { tsMs: 160, speechActive: true },
        { tsMs: 180, speechActive: true },
        { tsMs: 200, speechActive: false },
        { tsMs: 320, speechActive: false },
        { tsMs: 460, speechActive: false },
      ],
      machine
    );

    expect(segments).toHaveLength(1);
    expect(segments[0]).toEqual({
      startMs: 0,
      endMs: 240,
      durationMs: 240,
    });
  });
});
