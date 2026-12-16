// Audio metrics helpers reused by STT scheduler execution modules.
import type { SttAudioInput } from 'shared/stt/types';

const WAV_HEADER_BYTES = 44;

export const toAudioDurationMs = (input: SttAudioInput | null): number => {
  if (!input) {
    return 0;
  }
  const bytesPerSample = input.format.bitDepth / 8;
  const channelCount = input.format.channels;
  const sampleRate = input.format.sampleRate;
  if (bytesPerSample <= 0 || channelCount <= 0 || sampleRate <= 0) {
    return 0;
  }
  const pcmBytes = Math.max(0, input.audio.byteLength - WAV_HEADER_BYTES);
  const sampleCount = pcmBytes / bytesPerSample / channelCount;
  return Math.round((sampleCount / sampleRate) * 1000);
};

export const toBase64ByteLength = (byteLength: number): number => {
  if (byteLength <= 0) {
    return 0;
  }
  return Math.ceil(byteLength / 3) * 4;
};
