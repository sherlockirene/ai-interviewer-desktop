// sttDebugAudioDump persists sentence-window audio snapshots for local trim verification.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { isAudioDebugDumpWavStagesEnabled } from 'lib/audio-core/config/audioCoreFlags';
import { preloadLogger } from 'preload/logger';
import type { SttAudioInput } from 'shared/stt/types';

const DEBUG_DUMP_DIR_ENV = 'STT_SENTENCE_DEBUG_DUMP_DIR';

const toBuffer = (audio: Uint8Array): Buffer =>
  Buffer.from(audio);

const sanitizeToken = (value: string): string =>
  value.replace(/[^a-zA-Z0-9_-]/g, '_');

export const dumpSentenceCommitAudio = async (input: {
  requestId: number;
  providerId: string;
  postResample?: SttAudioInput | null;
  beforeTrim: SttAudioInput | null;
  afterTrim: SttAudioInput | null;
  metrics?: {
    inputSampleRate?: number | null;
    normalizedSampleRate?: number | null;
    resampledFrames?: number | null;
    droppedFrames?: number | null;
    speechSegmentsCount?: number | null;
    totalSpeechMs?: number | null;
    removedSilenceMs?: number | null;
    vadPaddingMs?: number | null;
  };
}): Promise<void> => {
  if (process.env.NODE_ENV !== 'development') {
    return;
  }
  const dumpDir = process.env[DEBUG_DUMP_DIR_ENV]?.trim();
  if (!dumpDir) {
    return;
  }
  if (!input.beforeTrim && !input.afterTrim) {
    return;
  }

  const now = new Date();
  const timeToken = sanitizeToken(
    `${now.toISOString()}_req-${input.requestId}_${input.providerId}`
  );

  try {
    await mkdir(dumpDir, { recursive: true });
    if (isAudioDebugDumpWavStagesEnabled() && input.postResample) {
      await writeFile(
        path.join(dumpDir, `${timeToken}_post_resample.wav`),
        toBuffer(input.postResample.audio)
      );
    }
    if (input.beforeTrim) {
      await writeFile(
        path.join(dumpDir, `${timeToken}_before_trim.wav`),
        toBuffer(input.beforeTrim.audio)
      );
    }
    if (input.afterTrim) {
      await writeFile(
        path.join(dumpDir, `${timeToken}_after_trim.wav`),
        toBuffer(input.afterTrim.audio)
      );
    }
    await writeFile(
      path.join(dumpDir, `${timeToken}_meta.json`),
      JSON.stringify(
        {
          providerId: input.providerId,
          requestId: input.requestId,
          beforeTrimBytes: input.beforeTrim?.audio.byteLength ?? 0,
          afterTrimBytes: input.afterTrim?.audio.byteLength ?? 0,
          postResampleBytes: input.postResample?.audio.byteLength ?? 0,
          metrics: input.metrics ?? {},
          createdAt: new Date().toISOString(),
        },
        null,
        2
      )
    );
    preloadLogger.info('[stt] sentence debug audio dumped', {
      providerId: input.providerId,
      requestId: input.requestId,
      dumpDir,
      wrotePostResample:
        isAudioDebugDumpWavStagesEnabled() && Boolean(input.postResample),
      wroteBeforeTrim: Boolean(input.beforeTrim),
      wroteAfterTrim: Boolean(input.afterTrim),
      wroteMeta: true,
    });
  } catch (error) {
    preloadLogger.warn('[stt] sentence debug audio dump failed', {
      providerId: input.providerId,
      requestId: input.requestId,
      dumpDir,
      errorMessage: error instanceof Error ? error.message : String(error),
    });
  }
};
