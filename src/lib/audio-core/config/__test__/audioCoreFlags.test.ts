// Unit tests for audio-core feature-flag parsing helpers.
import { afterEach, describe, expect, it } from 'vitest';

import {
  getAudioVadEngine,
  getAudioVadSileroMode,
} from '../audioCoreFlags';

describe('audioCoreFlags', () => {
  afterEach(() => {
    process.env.AUDIO_VAD_ENGINE = undefined;
    process.env['audio.vad.engine'] = undefined;
    process.env.AUDIO_VAD_SILERO_MODE = undefined;
    process.env['audio.vad.silero.mode'] = undefined;
  });

  it('maps legacy ricky alias to silero', () => {
    process.env.AUDIO_VAD_ENGINE = 'ricky';

    expect(getAudioVadEngine()).toBe('silero');
  });

  it('parses silero replace mode', () => {
    process.env.AUDIO_VAD_SILERO_MODE = 'replace';

    expect(getAudioVadSileroMode()).toBe('replace');
  });
});
