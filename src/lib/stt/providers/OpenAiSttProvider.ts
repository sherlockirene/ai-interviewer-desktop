// OpenAI transcription provider for converting audio into text.
import type {
  SttAudioInput,
  SttProvider,
  SttProviderResult,
} from 'shared/stt/types';

export type OpenAiSttProviderConfig = {
  apiKey: string;
  model?: string;
  baseUrl?: string;
  language?: string;
  signalProvider?: () => AbortSignal | undefined;
};

type OpenAiTranscriptionResponse = {
  text?: string;
  language?: string;
};

const DEFAULT_MODEL = 'whisper-1';
const DEFAULT_BASE_URL = 'https://api.openai.com/v1';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const createOpenAiError = (status: number, message: string): Error => {
  const error = new Error(message);
  error.name = 'OpenAiApiError';
  (error as { status?: number }).status = status;
  return error;
};

/**
 * OpenAI Whisper transcription provider for batch audio conversion.
 */
export class OpenAiSttProvider implements SttProvider {
  private readonly apiKey: string;
  private readonly model: string;
  private readonly baseUrl: string;
  private readonly language?: string;
  private readonly signalProvider?: () => AbortSignal | undefined;

  constructor(config: OpenAiSttProviderConfig) {
    this.apiKey = config.apiKey;
    this.model = config.model ?? DEFAULT_MODEL;
    this.baseUrl = config.baseUrl ?? DEFAULT_BASE_URL;
    this.language = config.language;
    this.signalProvider = config.signalProvider;
  }

  public async transcribe(
    input: SttAudioInput
  ): Promise<SttProviderResult> {
    const form = new FormData();
    const blob = new Blob([Uint8Array.from(input.audio)], {
      type: input.mimeType,
    });

    form.append('file', blob, 'audio.wav');
    form.append('model', this.model);
    form.append('response_format', 'json');
    if (this.language) {
      form.append('language', this.language);
    }

    const response = await fetch(`${this.baseUrl}/audio/transcriptions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: form,
      signal: this.signalProvider?.(),
    });

    let payload: OpenAiTranscriptionResponse | null = null;
    try {
      payload = (await response.json()) as OpenAiTranscriptionResponse;
    } catch (_error) {
      payload = null;
    }

    if (!response.ok) {
      const message =
        payload && isRecord(payload)
          ? JSON.stringify(payload)
          : 'OpenAI transcription failed.';
      throw createOpenAiError(response.status, message);
    }

    return {
      text: payload?.text ?? '',
      language: payload?.language,
    };
  }
}
