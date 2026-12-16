// Unit tests for the OpenAiSttProvider transcription adapter.
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { SttAudioInput } from 'shared/stt/types';
import { OpenAiSttProvider } from '../OpenAiSttProvider';

const createProvider = () =>
  new OpenAiSttProvider({ apiKey: 'test-key', model: 'whisper-1' });

const inputAudio = new Uint8Array([0, 1, 2, 3]);

const input: SttAudioInput = {
  audio: inputAudio,
  format: { sampleRate: 16000, channels: 1, bitDepth: 16 },
  mimeType: 'audio/wav',
  source: 'system',
};

describe('OpenAiSttProvider', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('returns normalized transcript fields', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      expect(init?.body).toBeInstanceOf(FormData);
      return new Response(JSON.stringify({ text: 'Hello', language: 'en' }), {
        status: 200,
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const provider = createProvider();
    const result = await provider.transcribe(input);

    expect(result).toEqual({ text: 'Hello', language: 'en' });
  });

  it('throws an error with status when the API fails', async () => {
    const fetchMock = vi.fn(async () => {
      return new Response(JSON.stringify({ error: 'bad' }), { status: 429 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const provider = createProvider();

    await expect(provider.transcribe(input)).rejects.toMatchObject({
      status: 429,
    });
  });
});
