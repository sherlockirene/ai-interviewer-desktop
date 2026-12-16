// 统一 replay_evidence profile 的 VAD、静音压缩和空音频结果测试。
import { describe, expect, it } from 'vitest';

import { decodeSnapshotPcm16 } from 'lib/audio-core/vad/postprocess/decodeSnapshotPcm16';
import { createSpeechAudioProcessingEngine } from '../SpeechAudioProcessingEngine';
import { REPLAY_EVIDENCE_MIN_SPEECH_MS } from '../speechAudioProcessingTypes';

const createEnergyEngine = (sampleRate: number) =>
  createSpeechAudioProcessingEngine({
    profile: 'replay_evidence',
    format: { sampleRate, channels: 1, bitDepth: 16 },
    source: 'device',
    policy: {
      sileroRefineEnabled: false,
      paddingMs: 80,
      minSpeechMs: REPLAY_EVIDENCE_MIN_SPEECH_MS,
      mergeGapMs: 240,
    },
  });

describe('replay_evidence profile', () => {
  it('compacts silence around speech using the shared audio-core VAD pipeline', async () => {
    const sampleRate = 1_000;
    const silenceBefore = new Int16Array(sampleRate).fill(0);
    const speech = new Int16Array(sampleRate).fill(8_000);
    const silenceAfter = new Int16Array(sampleRate).fill(0);
    const samples = new Int16Array(
      silenceBefore.length + speech.length + silenceAfter.length
    );
    samples.set(silenceBefore, 0);
    samples.set(speech, silenceBefore.length);
    samples.set(silenceAfter, silenceBefore.length + speech.length);

    const result = await createEnergyEngine(sampleRate).processReplayEvidence({
      samples,
    });

    const compactedSamples = decodeSnapshotPcm16({
      audio: result.audio,
      format: result.format,
      mimeType: result.mimeType,
      source: result.source,
    });

    expect(compactedSamples.length).toBeLessThan(samples.length);
    expect(result.stats.durationSec).toBeCloseTo(3, 1);
    expect(result.stats.effectiveSpeechSec).toBeGreaterThan(0.9);
    expect(result.stats.removedSilenceMs).toBeGreaterThan(1_000);
    expect(result.stats.speechSegmentsCount).toBeGreaterThanOrEqual(1);
    expect(result.stats.vadEngine).toBe('energy');
    expect(result.stats.compactEnabled).toBe(true);
    expect(result.stats.outputKind).toBe('compact');
    expect(result.stats.processingVersion).toBe(1);
  });

  it('classifies confirmed silence as empty audio', async () => {
    const result = await createEnergyEngine(1_000).processReplayEvidence({
      samples: new Int16Array(1_000),
    });

    expect(result.stats.outputKind).toBe('empty_audio');
    expect(result.stats.processingVersion).toBe(1);
  });

  it('classifies repeated transient local noise as empty replay evidence', async () => {
    const samples = new Int16Array(4_000);
    for (let start = 100; start < samples.length; start += 200) {
      samples.fill(2_000, start, Math.min(samples.length, start + 30));
    }

    const result = await createEnergyEngine(1_000).processReplayEvidence({
      samples,
    });

    expect(result.stats.outputKind).toBe('empty_audio');
    expect(result.stats.speechSegmentsCount).toBe(0);
  });

  it('classifies one padded 130 ms noise burst as empty replay evidence', async () => {
    const samples = new Int16Array(2_000);
    samples.fill(2_000, 1_000, 1_130);

    const result = await createEnergyEngine(1_000).processReplayEvidence({
      samples,
    });

    expect(result.stats.outputKind).toBe('empty_audio');
    expect(result.stats.speechSegmentsCount).toBe(0);
  });
});
