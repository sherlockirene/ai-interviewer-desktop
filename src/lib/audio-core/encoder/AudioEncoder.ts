// Audio encoder contract for pluggable output formats in audio-core.
import type { AudioFormat } from 'shared/audio/types';

export type EncodedAudioPayload = {
  bytes: Uint8Array;
  voiceFormat: string;
  dataLen: number;
  mimeType: 'audio/wav';
};

export interface AudioEncoder {
  encode(data: Int16Array, format: AudioFormat): EncodedAudioPayload;
}
