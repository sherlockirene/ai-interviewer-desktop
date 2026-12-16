// Unit tests for sentence-window debug audio dump helper.
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { dumpSentenceCommitAudio } from '../sttDebugAudioDump';

const DEBUG_ENV = 'STT_SENTENCE_DEBUG_DUMP_DIR';
const DEBUG_WAV_STAGES_ENV = 'AUDIO_DEBUG_DUMP_WAV_STAGES';

const createAudioInput = (size: number) => ({
  audio: new Uint8Array(size),
  format: { sampleRate: 16000, channels: 1, bitDepth: 16 as const },
  mimeType: 'audio/wav' as const,
  source: 'device' as const,
});

afterEach(async () => {
  process.env[DEBUG_ENV] = undefined;
  process.env[DEBUG_WAV_STAGES_ENV] = undefined;
  process.env.NODE_ENV = 'test';
});

describe('dumpSentenceCommitAudio', () => {
  it('writes before/after wav files in development when dump dir is configured', async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), 'stt-debug-dump-'));
    try {
      process.env.NODE_ENV = 'development';
      process.env[DEBUG_ENV] = tempDir;

      await dumpSentenceCommitAudio({
        requestId: 7,
        providerId: 'tencent-asr',
        postResample: createAudioInput(96),
        beforeTrim: createAudioInput(64),
        afterTrim: createAudioInput(32),
      });

      const files = await readdir(tempDir);
      expect(files.some(file => file.endsWith('_post_resample.wav'))).toBe(true);
      expect(files.some(file => file.endsWith('_before_trim.wav'))).toBe(true);
      expect(files.some(file => file.endsWith('_after_trim.wav'))).toBe(true);
      expect(files.some(file => file.endsWith('_meta.json'))).toBe(true);
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  it('skips writing outside development mode', async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), 'stt-debug-dump-'));
    try {
      process.env.NODE_ENV = 'test';
      process.env[DEBUG_ENV] = tempDir;

      await dumpSentenceCommitAudio({
        requestId: 8,
        providerId: 'tencent-asr',
        postResample: createAudioInput(96),
        beforeTrim: createAudioInput(64),
        afterTrim: createAudioInput(32),
      });

      const files = await readdir(tempDir);
      expect(files).toEqual([]);
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  it('can disable staged dump via audio debug flag', async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), 'stt-debug-dump-'));
    try {
      process.env.NODE_ENV = 'development';
      process.env[DEBUG_ENV] = tempDir;
      process.env[DEBUG_WAV_STAGES_ENV] = 'false';

      await dumpSentenceCommitAudio({
        requestId: 9,
        providerId: 'tencent-asr',
        postResample: createAudioInput(96),
        beforeTrim: createAudioInput(64),
        afterTrim: createAudioInput(32),
      });

      const files = await readdir(tempDir);
      expect(files.some(file => file.endsWith('_post_resample.wav'))).toBe(
        false
      );
      expect(files.some(file => file.endsWith('_before_trim.wav'))).toBe(true);
      expect(files.some(file => file.endsWith('_after_trim.wav'))).toBe(true);
      expect(files.some(file => file.endsWith('_meta.json'))).toBe(true);
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });
});
