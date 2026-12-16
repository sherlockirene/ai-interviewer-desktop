import { WavPcm16Encoder } from 'lib/audio-core/encoder/WavPcm16Encoder';
import type { AudioFormat } from 'shared/audio/types';
import type { SttAudioInput } from 'shared/stt/types';

const wavEncoder = new WavPcm16Encoder();

export const encodeVadOutput = (input: {
  samples: Int16Array;
  format: AudioFormat;
  source: SttAudioInput['source'];
}): SttAudioInput => {
  const encoded = wavEncoder.encode(input.samples, input.format);
  return {
    audio: encoded.bytes,
    format: input.format,
    mimeType: encoded.mimeType,
    source: input.source,
  };
};
