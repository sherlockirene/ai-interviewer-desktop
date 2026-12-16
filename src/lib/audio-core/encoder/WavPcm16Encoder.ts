// WAV PCM16 encoder implementation that preserves current payload behavior.
import type { AudioFormat } from 'shared/audio/types';
import { encodeWav } from 'lib/audio/recording/encodeWav';
import type { AudioEncoder, EncodedAudioPayload } from './AudioEncoder';

export class WavPcm16Encoder implements AudioEncoder {
  public encode(data: Int16Array, format: AudioFormat): EncodedAudioPayload {
    const bytes = encodeWav(data, format);
    return {
      bytes,
      voiceFormat: 'wav',
      dataLen: bytes.byteLength,
      mimeType: 'audio/wav',
    };
  }
}
