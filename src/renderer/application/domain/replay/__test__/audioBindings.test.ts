import { describe, expect, it } from 'vitest';
import {
  buildAudioBindingSegment,
  buildUnboundAudioSegment,
  bindUnboundAudioSegment,
  mergeAudioBinding,
  mergeUnboundAudioSegment,
  readAudioBindings,
  readUnboundAudioSegments,
  removeAudioBindingSegment,
  resolveAudioEvidenceProcessingState,
} from '../audioBindings';

const baseSegment = {
  segmentId: 'segment-1',
  audioParty: 'local' as const,
  semanticRole: 'candidate_answer_source' as const,
  durationSec: 12,
  effectiveSpeechSec: 8,
  storageRef: 'audio://segment-1',
  capturedAt: 100,
  boundAt: 120,
  captureConfig: {
    vadEngine: 'silero',
    vadCompactEnabled: true,
    trackProfile: 'sentence_window_commit',
  },
  removedSilenceMs: 6_000,
  speechSegmentsCount: 2,
  vadEngine: 'energy' as const,
  compactEnabled: true,
};

describe('audioBindings', () => {
  it('merges candidate answer source binding without dropping existing metadata', () => {
    const metadata = mergeAudioBinding(
      { existing: true },
      'candidateAnswerSource',
      baseSegment
    );

    expect(metadata).toMatchObject({
      existing: true,
      audioBindings: {
        candidateAnswerSource: [baseSegment],
      },
    });
  });

  it('merges question source binding independently', () => {
    const metadata = mergeAudioBinding({}, 'questionSource', {
      ...baseSegment,
      semanticRole: 'question_source',
    });

    expect(readAudioBindings(metadata).questionSource).toHaveLength(1);
    expect(readAudioBindings(metadata).candidateAnswerSource).toEqual([]);
  });

  it('does not duplicate a segment when recovery is retried', () => {
    const once = mergeAudioBinding(
      {},
      'candidateAnswerSource',
      baseSegment
    );
    const twice = mergeAudioBinding(
      once,
      'candidateAnswerSource',
      baseSegment
    );

    expect(readAudioBindings(twice).candidateAnswerSource).toEqual([
      baseSegment,
    ]);
  });

  it('updates an existing segment without changing its capsule order', () => {
    const secondSegment = {
      ...baseSegment,
      segmentId: 'segment-2',
      storageRef: 'audio://segment-2',
      capturedAt: 200,
      boundAt: 220,
    };
    const withTwoSegments = mergeAudioBinding(
      mergeAudioBinding({}, 'candidateAnswerSource', baseSegment),
      'candidateAnswerSource',
      secondSegment
    );

    const updated = mergeAudioBinding(
      withTwoSegments,
      'candidateAnswerSource',
      {
        ...baseSegment,
        transcription: {
          status: 'transcribing',
          providerId: 'macos',
        },
      }
    );

    expect(
      readAudioBindings(updated).candidateAnswerSource.map(
        segment => segment.segmentId
      )
    ).toEqual(['segment-1', 'segment-2']);
    expect(
      readAudioBindings(updated).candidateAnswerSource[0]?.transcription
    ).toEqual({ status: 'transcribing', providerId: 'macos' });
  });

  it('does not duplicate an unbound segment when persistence is retried', () => {
    const unbound = {
      ...baseSegment,
      reason: 'missing_active_card' as const,
      unboundAt: 120,
    };
    const once = mergeUnboundAudioSegment({}, unbound);
    const twice = mergeUnboundAudioSegment(once, {
      ...unbound,
      unboundAt: 130,
    });

    expect(readUnboundAudioSegments(twice)).toEqual([
      expect.objectContaining({ segmentId: 'segment-1', unboundAt: 130 }),
    ]);
  });

  it('builds persisted audio binding with replay VAD compact metrics', () => {
    const segment = buildAudioBindingSegment({
      audioParty: 'local',
      semanticRole: 'candidate_answer_source',
      boundAt: 120,
      segment: {
        segmentId: 'local-audio-1',
        durationSec: 10,
        effectiveSpeechSec: 4,
        storageRef: '/recordings/local.wav',
        capturedAt: 100,
        captureConfig: { mode: 'device' },
        removedSilenceMs: 6_000,
        speechSegmentsCount: 2,
        vadEngine: 'energy',
        compactEnabled: true,
      },
    });

    expect(segment).toMatchObject({
      removedSilenceMs: 6_000,
      speechSegmentsCount: 2,
      vadEngine: 'energy',
      compactEnabled: true,
    });
  });

  it('treats legacy audio without processing state as ready', () => {
    expect(resolveAudioEvidenceProcessingState(baseSegment)).toEqual({
      status: 'ready',
    });
  });

  it('derives raw fallback state from the unified processing output', () => {
    expect(
      resolveAudioEvidenceProcessingState({
        ...baseSegment,
        outputKind: 'raw_fallback',
        processingVersion: 2,
      })
    ).toEqual({ status: 'raw_fallback', version: 2 });
  });

  it('preserves explicit processing errors when unbound audio is recovered', () => {
    const unbound = buildUnboundAudioSegment({
      audioParty: 'remote',
      semanticRole: 'question_source',
      reason: 'missing_active_card',
      unboundAt: 130,
      segment: {
        segmentId: 'remote-error-1',
        durationSec: 10,
        effectiveSpeechSec: 0,
        storageRef: '/recordings/remote-error.wav',
        capturedAt: 100,
        captureConfig: { mode: 'native' },
        processingState: {
          status: 'error',
          errorCode: 'vad_processing_failed',
        },
      },
    });

    expect(bindUnboundAudioSegment(unbound, 150).processingState).toEqual({
      status: 'error',
      errorCode: 'vad_processing_failed',
    });
  });

  it('removes one persisted audio binding segment by id', () => {
    const metadata = {
      audioBindings: {
        questionSource: [
          {
            ...baseSegment,
            segmentId: 'question-1',
            semanticRole: 'question_source',
          },
        ],
        candidateAnswerSource: [
          {
            ...baseSegment,
            segmentId: 'answer-1',
          },
        ],
      },
    };

    const next = removeAudioBindingSegment(
      metadata,
      'candidateAnswerSource',
      'answer-1'
    );

    expect(readAudioBindings(next).questionSource).toHaveLength(1);
    expect(readAudioBindings(next).candidateAnswerSource).toEqual([]);
  });
});
