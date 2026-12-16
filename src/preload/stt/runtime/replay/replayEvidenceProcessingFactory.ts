// 为 preload 的本地伴随录音与 STT 音频证据创建同一套 Silero 处理实例。

import {
  getAudioVadSileroInferenceTimeoutMs,
  getAudioVadSileroInitTimeoutMs,
} from 'lib/audio-core/config/audioCoreFlags';
import type { ReplayEvidenceAudioProcessingEngine } from 'lib/audio-core/pipeline/SpeechAudioProcessingEngine';
import { createSpeechAudioProcessingEngine } from 'lib/audio-core/pipeline/SpeechAudioProcessingEngine';
import { createReplayEvidencePolicy } from 'lib/audio-core/pipeline/speechAudioProcessingTypes';
import type { VadProvider } from 'lib/audio-core/vad';
import type { AudioFormat } from 'shared/audio/types';
import type { SttAudioInput } from 'shared/stt/types';

import { resolveSileroVadAssetPaths } from '../silero/assets';
import { createSttSileroVadProvider } from '../silero/provider';

/** 创建一条 replay_evidence 引擎所需的物理音频事实与可替换 Silero provider。 */
export type NodeReplayEvidenceEngineOptions = {
  /** 当前处理实例固定的 PCM 格式。 */
  format: AudioFormat;
  /** 当前处理实例固定的物理音频来源。 */
  source: SttAudioInput['source'];
  /** 测试或宿主可注入的 Silero provider；省略时使用 preload 生产实现。 */
  createSileroProvider?: () => VadProvider;
};

/** 创建 preload 进程可通过 renderer bridge 执行的 Silero VAD provider。 */
export const createNodeReplayEvidenceSileroProvider = (): VadProvider => {
  const assets = resolveSileroVadAssetPaths();
  return createSttSileroVadProvider({
    modelUrl: assets.modelUrl,
    onnxWASMBasePath: assets.onnxWASMBasePath,
    onnxWasmUrl: assets.onnxWasmUrl,
    onnxMjsUrl: assets.onnxMjsUrl,
    initTimeoutMs: getAudioVadSileroInitTimeoutMs(),
    inferenceTimeoutMs: getAudioVadSileroInferenceTimeoutMs(),
  });
};

/**
 * 创建隔离的 replay_evidence 统一引擎。
 * @param options 当前音频格式、来源和可选的测试 Silero provider。
 */
export const createNodeReplayEvidenceEngine = (
  options: NodeReplayEvidenceEngineOptions
): ReplayEvidenceAudioProcessingEngine => {
  const createSileroProvider =
    options.createSileroProvider ?? createNodeReplayEvidenceSileroProvider;
  return createSpeechAudioProcessingEngine({
    profile: 'replay_evidence',
    format: options.format,
    source: options.source,
    policy: createReplayEvidencePolicy({
      sileroRefineEnabled: true,
    }),
    vadProviders: { silero: createSileroProvider() },
  });
};
