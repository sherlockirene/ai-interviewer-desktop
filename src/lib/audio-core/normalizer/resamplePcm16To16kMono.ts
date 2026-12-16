// PCM16 resample/normalize helpers used before STT batch buffering.
import type { AudioChunk } from 'shared/audio/types';

const TARGET_SAMPLE_RATE = 16_000;

const clampToInt16 = (value: number): number => {
  if (value > 32_767) {
    return 32_767;
  }
  if (value < -32_768) {
    return -32_768;
  }
  return Math.round(value);
};

const toMono = (input: Int16Array, channels: number): Int16Array => {
  if (channels <= 1) {
    return input;
  }
  const frameCount = Math.floor(input.length / channels);
  const mono = new Int16Array(frameCount);
  for (let frame = 0; frame < frameCount; frame += 1) {
    let sum = 0;
    const baseIndex = frame * channels;
    for (let channel = 0; channel < channels; channel += 1) {
      sum += input[baseIndex + channel] ?? 0;
    }
    mono[frame] = clampToInt16(sum / channels);
  }
  return mono;
};

const resampleLinear = (
  input: Int16Array,
  fromSampleRate: number,
  toSampleRate: number
): Int16Array => {
  if (input.length === 0) {
    return input;
  }
  if (fromSampleRate === toSampleRate) {
    return input;
  }
  const outputLength = Math.max(
    1,
    Math.floor((input.length * toSampleRate) / fromSampleRate)
  );
  const output = new Int16Array(outputLength);
  const ratio = fromSampleRate / toSampleRate;

  for (let index = 0; index < outputLength; index += 1) {
    const sourcePosition = index * ratio;
    const left = Math.floor(sourcePosition);
    const right = Math.min(input.length - 1, left + 1);
    const fraction = sourcePosition - left;
    const sample = input[left] + (input[right] - input[left]) * fraction;
    output[index] = clampToInt16(sample);
  }

  return output;
};

export type ResampleResult = {
  chunk: AudioChunk;
  inputSampleRate: number;
  inputFrames: number;
  outputFrames: number;
  droppedFrames: number;
};

export const resamplePcm16To16kMono = (
  chunk: AudioChunk
): ResampleResult => {
  const inputChannels = Math.max(1, chunk.format.channels);
  const inputFrames = Math.floor(chunk.data.length / inputChannels);
  const monoData = toMono(chunk.data, inputChannels);
  const normalizedData = resampleLinear(
    monoData,
    chunk.format.sampleRate,
    TARGET_SAMPLE_RATE
  );
  const outputFrames = normalizedData.length;

  return {
    inputSampleRate: chunk.format.sampleRate,
    inputFrames,
    outputFrames,
    droppedFrames: Math.max(0, inputFrames - outputFrames),
    chunk: {
      ...chunk,
      data: normalizedData,
      format: {
        sampleRate: TARGET_SAMPLE_RATE,
        channels: 1,
        bitDepth: 16,
      },
    },
  };
};
