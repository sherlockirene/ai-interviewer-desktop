import { describe, expect, it, vi } from 'vitest';
import { resolveSentencePayload } from '../sentencePayloadPolicy';
import {
  policyRegressionFixtures,
  SENTENCE_AUDIO_LIMIT_BYTES,
} from './sentencePayloadRegressionFixtures';

describe('resolveSentencePayload', () => {
  it.each(policyRegressionFixtures)(
    'returns expected decision for $id',
    fixture => {
      const getCommitSnapshot = vi.fn();
      for (const snapshot of fixture.snapshots) {
        getCommitSnapshot.mockReturnValueOnce(snapshot);
      }

      const result = resolveSentencePayload({
        windowSeconds: fixture.windowSeconds,
        trimLeadingSilence: true,
        minSpeechMs: 300,
        maxAudioBytes: SENTENCE_AUDIO_LIMIT_BYTES,
        getCommitSnapshot,
      });

      expect(result.decision).toBe(fixture.expectedDecision);
      expect(result.effectiveWindowSeconds).toBe(
        fixture.expectedEffectiveWindowSeconds
      );
      expect(result.triggerReason).toBe(fixture.expectedTriggerReason);
      expect(getCommitSnapshot).toHaveBeenCalledTimes(fixture.expectedCalls);
      expect(getCommitSnapshot).toHaveBeenNthCalledWith(1, {
        seconds: fixture.windowSeconds,
        trimLeadingSilence: true,
        minSpeechMs: 300,
      });
      if (fixture.expectedCalls > 1) {
        expect(getCommitSnapshot).toHaveBeenNthCalledWith(2, {
          seconds: fixture.expectedEffectiveWindowSeconds,
          trimLeadingSilence: true,
          minSpeechMs: 300,
        });
      }
      if (fixture.expectedDecision === 'EMPTY') {
        expect(result.input).toBeNull();
      }
    }
  );

  it('keeps decision stable across repeated runs for the same fixture', () => {
    const fixture = policyRegressionFixtures.find(
      candidate => candidate.id === 'truncated-long-pause'
    );
    if (!fixture) {
      throw new Error('fixture not found');
    }

    for (let run = 0; run < 3; run += 1) {
      const getCommitSnapshot = vi.fn();
      for (const snapshot of fixture.snapshots) {
        getCommitSnapshot.mockReturnValueOnce(snapshot);
      }
      const result = resolveSentencePayload({
        windowSeconds: fixture.windowSeconds,
        trimLeadingSilence: true,
        minSpeechMs: 300,
        maxAudioBytes: SENTENCE_AUDIO_LIMIT_BYTES,
        getCommitSnapshot,
      });
      expect(result.decision).toBe('TRUNCATED');
      expect(result.effectiveWindowSeconds).toBe(52);
    }
  });
});
