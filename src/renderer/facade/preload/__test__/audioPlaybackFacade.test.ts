// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AudioBindingSegment } from 'renderer/application/domain/replay/audioBindings';
import {
  pauseReplayAudioBinding,
  playReplayAudioBinding,
  subscribeReplayAudioPlayback,
} from '../audioPlaybackFacade';

const createSegment = (
  storageRef: string,
  segmentId = 'audio-segment-1'
): AudioBindingSegment => ({
  segmentId,
  audioParty: 'local',
  semanticRole: 'candidate_answer_source',
  durationSec: 5,
  effectiveSpeechSec: 3,
  storageRef,
  capturedAt: 10,
  boundAt: 20,
  captureConfig: { mode: 'device' },
});

describe('playReplayAudioBinding', () => {
  beforeEach(() => {
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:replay-audio-1'),
      revokeObjectURL: vi.fn(),
    });
    vi.stubGlobal('Blob', vi.fn());
    vi.stubGlobal('window', {
      App: {
        audioRecording: {
          readPlaybackAudio: vi.fn().mockResolvedValue({
            audio: new Uint8Array([1, 2, 3]).buffer,
            mimeType: 'audio/wav',
          }),
        },
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('loads the bound recording through preload and plays a blob URL', async () => {
    const playMock = vi.fn().mockResolvedValue(undefined);
    const createdSources: string[] = [];

    vi.stubGlobal(
      'Audio',
      vi.fn((src: string) => {
        createdSources.push(src);
        return {
          play: playMock,
          pause: vi.fn(),
          addEventListener: vi.fn(),
        };
      })
    );

    await playReplayAudioBinding(createSegment('/tmp/local answer.wav'));

    expect(
      window.App.audioRecording?.readPlaybackAudio
    ).toHaveBeenCalledWith({ path: '/tmp/local answer.wav' });
    expect(URL.createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
    expect(createdSources).toEqual(['blob:replay-audio-1']);
    expect(playMock).toHaveBeenCalledTimes(1);
  });

  it('pauses the previous replay audio before playing the next segment', async () => {
    const playMock = vi.fn().mockResolvedValue(undefined);
    const pauseMock = vi.fn();

    const createObjectURL = vi
      .fn()
      .mockReturnValueOnce('blob:first')
      .mockReturnValueOnce('blob:second');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });
    vi.stubGlobal('Audio', vi.fn(() => ({
      play: playMock,
      pause: pauseMock,
      addEventListener: vi.fn(),
    })));

    await playReplayAudioBinding(createSegment('/tmp/first.wav', 'first'));
    await playReplayAudioBinding(createSegment('/tmp/second.wav', 'second'));

    expect(playMock).toHaveBeenCalledTimes(2);
    expect(pauseMock).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:first');
  });

  it('publishes playback progress and pause state for the active segment', async () => {
    const listeners = new Map<string, () => void>();
    const stateUpdates: unknown[] = [];
    const unsubscribe = subscribeReplayAudioPlayback(update => {
      stateUpdates.push(update);
    });
    const audio = {
      currentTime: 2,
      duration: 5,
      play: vi.fn().mockResolvedValue(undefined),
      pause: vi.fn(),
      addEventListener: vi.fn((event: string, listener: () => void) => {
        listeners.set(event, listener);
      }),
    };
    vi.stubGlobal('Audio', vi.fn(() => audio));

    await playReplayAudioBinding(createSegment('/tmp/answer.wav', 'answer-1'));
    listeners.get('timeupdate')?.();
    pauseReplayAudioBinding('answer-1');
    unsubscribe();

    expect(stateUpdates).toContainEqual({
      segmentId: 'answer-1',
      status: 'playing',
      progress: 0,
    });
    expect(stateUpdates).toContainEqual({
      segmentId: 'answer-1',
      status: 'playing',
      progress: 0.4,
    });
    expect(stateUpdates).toContainEqual({
      segmentId: 'answer-1',
      status: 'paused',
      progress: 0.4,
    });
  });
});
