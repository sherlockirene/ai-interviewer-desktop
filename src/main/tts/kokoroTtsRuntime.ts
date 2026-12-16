/** 中文：Kokoro 模型端口只负责意图到音频，生成 PCM WAV 不依赖供应商文件 IO。 */
import type { SpeechAudio, SpeechIntent } from 'shared/tts/types';

/** 中文：真实 native runtime 与测试替身共享的最小模型接口。 */
export type KokoroModel = {
  generate: (input: {
    text: string;
    sid: number;
    speed: number;
    enableExternalBuffer: false;
  }) => {
    samples: Float32Array;
    sampleRate: number;
  };
};

/** 中文：本地输入与音色校验在推理前完成，避免无效请求加载大模型。 */
export const validateKokoroSpeech = (
  intent: SpeechIntent,
  voiceId: string
): void => {
  if (!intent.text?.trim()) throw new Error('tts_text_required');
  if (Array.from(intent.text).length > 600)
    throw new Error('tts_text_too_long');
  if (!/^\d{1,3}$/.test(voiceId) || Number(voiceId) >= 103) {
    throw new Error('tts_voice_not_supported');
  }
};

/** 中文：本地与云端返回同形有界音频，播放和业务不感知模型协议。 */
export const createKokoroTtsRuntime = (model: KokoroModel) => ({
  synthesize: (intent: SpeechIntent, voiceId: string): SpeechAudio => {
    validateKokoroSpeech(intent, voiceId);
    const { samples, sampleRate } = model.generate({
      text: intent.text,
      sid: Number(voiceId),
      speed: 1,
      // 中文：Electron 的 V8 memory cage 不接受 native 外部 ArrayBuffer。
      enableExternalBuffer: false,
    });
    if (
      !(samples instanceof Float32Array) ||
      samples.length < 1 ||
      samples.length > 5_000_000 ||
      !Number.isInteger(sampleRate) ||
      sampleRate < 8000 ||
      sampleRate > 48000 ||
      !samples.every(Number.isFinite)
    ) {
      throw new Error('tts_audio_invalid');
    }
    const bytes = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(bytes);
    const text = (offset: number, value: string) => {
      for (let i = 0; i < value.length; i++)
        view.setUint8(offset + i, value.charCodeAt(i));
    };
    text(0, 'RIFF');
    view.setUint32(4, bytes.byteLength - 8, true);
    text(8, 'WAVE');
    text(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    text(36, 'data');
    view.setUint32(40, samples.length * 2, true);
    for (let i = 0; i < samples.length; i++) {
      const sample = Math.max(-1, Math.min(1, samples[i]));
      view.setInt16(
        44 + i * 2,
        Math.round(sample * (sample < 0 ? 32768 : 32767)),
        true
      );
    }
    return { bytes, sampleRate, mimeType: 'audio/wav' };
  },
});
