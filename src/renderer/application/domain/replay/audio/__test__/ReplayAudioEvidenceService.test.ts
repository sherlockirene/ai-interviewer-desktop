import { describe, expect, it, vi } from 'vitest';

import { ReplayAudioEvidenceService } from '../ReplayAudioEvidenceService';

const localSegment = {
  segmentId: 'local-1',
  durationSec: 2,
  effectiveSpeechSec: 1.5,
  storageRef: '/recordings/local-1.wav',
  capturedAt: 100,
  captureConfig: { mode: 'device' },
};

const remoteSegment = {
  ...localSegment,
  segmentId: 'remote-1',
  audioParty: 'remote' as const,
  storageRef: '/recordings/remote-1.wav',
};

const createService = () => {
  const bindAudioSegment = vi.fn().mockResolvedValue({ kind: 'bound' });
  const logger = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };
  return {
    bindAudioSegment,
    logger,
    service: new ReplayAudioEvidenceService({ bindAudioSegment, logger }),
  };
};

describe('ReplayAudioEvidenceService', () => {
  it('binds interviewee local audio to the old card and remote audio to the new card', async () => {
    const { bindAudioSegment, service } = createService();

    await service.bindSubmitted({
      snapshot: {
        sessionId: 'session-1',
        mode: 'interviewee',
        oldActiveCardId: 'old-card',
      },
      destination: { newCardId: 'new-card' },
      segments: { local: localSegment, remote: remoteSegment },
    });

    expect(bindAudioSegment).toHaveBeenNthCalledWith(1, {
      sessionId: 'session-1',
      activeCardId: 'old-card',
      mode: 'interviewee',
      segment: { ...localSegment, audioParty: 'local' },
    });
    expect(bindAudioSegment).toHaveBeenNthCalledWith(2, {
      sessionId: 'session-1',
      activeCardId: 'new-card',
      mode: 'interviewee',
      segment: remoteSegment,
    });
  });

  it('binds both interviewer audio parties to the submit-time current card', async () => {
    const { bindAudioSegment, service } = createService();

    await service.bindSubmitted({
      snapshot: {
        sessionId: 'session-1',
        mode: 'interviewer',
        oldActiveCardId: 'card-1',
      },
      destination: { currentCardId: 'card-1' },
      segments: { local: localSegment, remote: remoteSegment },
    });

    expect(bindAudioSegment).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        activeCardId: 'card-1',
        mode: 'interviewer',
        segment: expect.objectContaining({ audioParty: 'local' }),
      })
    );
    expect(bindAudioSegment).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        activeCardId: 'card-1',
        mode: 'interviewer',
        segment: remoteSegment,
      })
    );
  });

  it('keeps binding the other party when one audio binding fails', async () => {
    const { bindAudioSegment, logger, service } = createService();
    bindAudioSegment
      .mockRejectedValueOnce(new Error('local failed'))
      .mockResolvedValueOnce({ kind: 'bound' });

    await service.bindSubmitted({
      snapshot: {
        sessionId: 'session-1',
        mode: 'interviewer',
        oldActiveCardId: 'card-1',
      },
      destination: { currentCardId: 'card-1' },
      segments: { local: localSegment, remote: remoteSegment },
    });

    expect(bindAudioSegment).toHaveBeenCalledTimes(2);
    expect(logger.warn).toHaveBeenCalledWith(
      'replay.audio.evidence.bind.failed',
      expect.objectContaining({ audioParty: 'local' })
    );
  });

  it('does not bind a missing party segment', async () => {
    const { bindAudioSegment, service } = createService();

    await service.bindSubmitted({
      snapshot: {
        sessionId: 'session-1',
        mode: 'interviewer',
        oldActiveCardId: 'card-1',
      },
      destination: { currentCardId: 'card-1' },
      segments: { local: null, remote: remoteSegment },
    });

    expect(bindAudioSegment).toHaveBeenCalledTimes(1);
    expect(bindAudioSegment).toHaveBeenCalledWith(
      expect.objectContaining({ segment: remoteSegment })
    );
  });
});
