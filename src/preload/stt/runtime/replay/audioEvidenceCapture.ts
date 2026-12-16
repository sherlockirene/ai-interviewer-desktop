// 将任意 STT 来源的统一 PCM 分叉到公共音频证据捕获 session。
import path from 'node:path';

import {
  createAudioEvidenceCapture,
  type AudioEvidenceCapture,
} from 'lib/audio-core/pipeline/AudioEvidenceCapture';
import { AudioEvidenceCaptureSession } from 'lib/audio-core/pipeline/AudioEvidenceCaptureSession';
import type { VadProvider } from 'lib/audio-core/vad';
import { NodeAudioFileWriter } from 'preload/audio/NodeAudioFileWriter';
import { NodePcm16SampleStore } from 'preload/audio/NodePcm16SampleStore';
import { createNodeReplayEvidenceEngine } from './replayEvidenceProcessingFactory';

/** 创建 Node 文件型音频证据捕获所需的运行时参数。 */
export type NodeAudioEvidenceCaptureOptions = {
  /** raw PCM 临时文件和最终 WAV 所在的应用录音目录。 */
  recordingsDirectory: string;
  /** 当前时间函数；用于稳定片段 ID 和 capturedAt。 */
  now?: () => number;
  /** 测试或宿主可注入的 Silero provider；生产默认使用 renderer bridge。 */
  createSileroProvider?: () => VadProvider;
};

/** 创建 preload STT 使用的文件型公共音频证据捕获。 */
export const createNodeAudioEvidenceCapture = (
  options: NodeAudioEvidenceCaptureOptions
): AudioEvidenceCapture => {
  const now = options.now ?? (() => Date.now());
  const writer = new NodeAudioFileWriter();
  let sequence = 0;

  return createAudioEvidenceCapture({
    createCaptureSession: input =>
      new AudioEvidenceCaptureSession({
        createStore: segmentId =>
          new NodePcm16SampleStore(
            path.join(options.recordingsDirectory, `${segmentId}.pcm`)
          ),
        createEngine: () =>
          createNodeReplayEvidenceEngine({
            format: input.format,
            source: input.source,
            createSileroProvider: options.createSileroProvider,
          }),
        nextSegmentId: () => {
          sequence += 1;
          return `audio_evidence_${now()}_${sequence}`;
        },
        persistResult: async (segmentId, result) => {
          const outputPath = path.join(
            options.recordingsDirectory,
            `${segmentId}.wav`
          );
          await writer.write(outputPath, result.audio);
          return outputPath;
        },
        now,
      }),
  });
};
