// Tencent sentence-recognition provider using short-lived TC3 credentials.
import { createHash, createHmac } from 'node:crypto';
import { request as httpsRequest } from 'node:https';
import type {
  SttAudioInput,
  SttProvider,
  SttProviderResult,
} from 'shared/stt/types';

export type TencentAsrTempCredential = {
  tmpSecretId: string;
  tmpSecretKey: string;
  token?: string;
  expiredAt: string;
  service: 'asr';
  region: string;
  endpoint: string;
  action: string;
  version: string;
};

export type TencentAsrSentenceProviderConfig = {
  credential: TencentAsrTempCredential;
  engServiceType?: string;
  language?: string;
  signalProvider?: () => AbortSignal | undefined;
};

type TencentAsrResponse = {
  Response?: {
    RequestId?: string;
    Result?: string;
    Error?: {
      Code?: string;
      Message?: string;
    };
    AudioDuration?: number;
  };
};

const CONTENT_TYPE = 'application/json; charset=utf-8';
const MOCK_RESULT_TEXTS = [
  '这是一个mock回答，请回答生命的意义',
  '这是一个mock回答，请描述一次性能优化实践',
  '这是一个mock回答，请解释你如何处理并发冲突',
];
let mockResultCursor = 0;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const toLowerDate = (timestampSeconds: number): string =>
  new Date(timestampSeconds * 1000).toISOString().slice(0, 10);

const toHex = (value: ArrayBuffer | Uint8Array): string =>
  Array.from(value instanceof Uint8Array ? value : new Uint8Array(value))
    .map(byte => byte.toString(16).padStart(2, '0'))
    .join('');

const base64Encode = (data: Uint8Array): string => {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(data).toString('base64');
  }
  let binary = '';
  for (const byte of data) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
};

const sha256Hex = (value: string): string =>
  createHash('sha256').update(value).digest('hex');

const hmacSha256 = (key: string | Uint8Array, value: string): Uint8Array =>
  createHmac('sha256', key).update(value).digest();

const createTencentAsrError = (
  status: number,
  message: string,
  code?: string
): Error => {
  const error = new Error(message);
  error.name = 'TencentAsrApiError';
  (error as { status?: number }).status = status;
  (error as { code?: string }).code = code;
  return error;
};

const resolveEngServiceType = (
  engServiceType: string | undefined,
  language: string | undefined
): string => {
  if (engServiceType && engServiceType.trim().length > 0) {
    return engServiceType.trim();
  }
  if (language?.toLowerCase().startsWith('en')) {
    return '16k_en';
  }
  return '16k_zh';
};

const estimateUsageSeconds = (input: SttAudioInput): number => {
  const pcmBytes = Math.max(0, input.audio.byteLength - 44);
  if (pcmBytes === 0) {
    return 1;
  }
  const sampleCount = pcmBytes / 2;
  const seconds =
    sampleCount / (input.format.sampleRate * input.format.channels);
  return Math.max(1, Math.ceil(seconds));
};

const resolveDurationFromResponse = (
  payload: TencentAsrResponse,
  fallbackSeconds: number
): number => {
  const durationMs = payload.Response?.AudioDuration;
  if (typeof durationMs !== 'number' || durationMs <= 0) {
    return fallbackSeconds;
  }
  return Math.max(1, Math.ceil(durationMs / 1000));
};

const isMockTencentCredential = (
  credential: TencentAsrTempCredential
): boolean =>
  credential.tmpSecretId.startsWith('TMPID_') &&
  credential.tmpSecretKey.startsWith('TMPKEY_') &&
  (credential.token?.startsWith('TMPTOKEN_') ?? false);

const isElectronRuntime = (): boolean =>
  typeof process !== 'undefined' &&
  Boolean(process.versions?.electron);

const createAbortError = (): Error => {
  const error = new Error('The operation was aborted.');
  error.name = 'AbortError';
  return error;
};

const parseTencentPayload = (
  bodyText: string
): TencentAsrResponse | null => {
  if (!bodyText) {
    return null;
  }
  try {
    return JSON.parse(bodyText) as TencentAsrResponse;
  } catch {
    return null;
  }
};

const postTencentAsrWithNodeHttps = async (input: {
  endpoint: string;
  headers: Record<string, string>;
  body: string;
  signal?: AbortSignal;
}): Promise<{ status: number; ok: boolean; payload: TencentAsrResponse | null }> =>
  new Promise((resolve, reject) => {
    const request = httpsRequest(
      {
        protocol: 'https:',
        hostname: input.endpoint,
        method: 'POST',
        path: '/',
        headers: {
          ...input.headers,
          'Content-Length': String(Buffer.byteLength(input.body)),
        },
      },
      response => {
        const chunks: Buffer[] = [];
        response.on('data', chunk => {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        });
        response.on('end', () => {
          const status = response.statusCode ?? 0;
          const bodyText = Buffer.concat(chunks).toString('utf8');
          const payload = parseTencentPayload(bodyText);
          resolve({
            status,
            ok: status >= 200 && status < 300,
            payload,
          });
        });
      }
    );

    request.on('error', error => {
      reject(error);
    });

    const abortHandler = () => {
      request.destroy(createAbortError());
    };

    if (input.signal) {
      if (input.signal.aborted) {
        request.destroy(createAbortError());
      } else {
        input.signal.addEventListener('abort', abortHandler, { once: true });
      }
    }

    request.on('close', () => {
      input.signal?.removeEventListener('abort', abortHandler);
    });

    request.write(input.body);
    request.end();
  });

const postTencentAsrWithFetch = async (input: {
  endpoint: string;
  headers: Record<string, string>;
  body: string;
  signal?: AbortSignal;
}): Promise<{ status: number; ok: boolean; payload: TencentAsrResponse | null }> => {
  const response = await fetch(`https://${input.endpoint}`, {
    method: 'POST',
    headers: input.headers,
    body: input.body,
    signal: input.signal,
  });

  let payload: TencentAsrResponse | null = null;
  try {
    payload = (await response.json()) as TencentAsrResponse;
  } catch {
    payload = null;
  }

  return {
    status: response.status,
    ok: response.ok,
    payload,
  };
};

/**
 * Tencent ASR provider for sentence-level recognition.
 */
export class TencentAsrSentenceProvider implements SttProvider {
  private readonly credential: TencentAsrTempCredential;
  private readonly engServiceType: string;
  private readonly signalProvider?: () => AbortSignal | undefined;

  constructor(config: TencentAsrSentenceProviderConfig) {
    this.credential = config.credential;
    this.engServiceType = resolveEngServiceType(
      config.engServiceType,
      config.language
    );
    this.signalProvider = config.signalProvider;
  }

  public async transcribe(input: SttAudioInput): Promise<SttProviderResult> {
    if (isMockTencentCredential(this.credential)) {
      const currentCursor = mockResultCursor;
      const mockTextBase =
        MOCK_RESULT_TEXTS[currentCursor % MOCK_RESULT_TEXTS.length] ??
        MOCK_RESULT_TEXTS[0];
      const mockText = `${mockTextBase}（mock-${currentCursor + 1}）`;
      mockResultCursor += 1;
      return {
        text: mockText,
        providerRequestId: 'mock-tencent-asr-sentence',
        usageSeconds: estimateUsageSeconds(input),
      };
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const endpoint = this.credential.endpoint;
    const action = this.credential.action;
    const actionLower = action.toLowerCase();
    const date = toLowerDate(timestamp);
    const credentialScope = `${date}/${this.credential.service}/tc3_request`;
    const audioBase64 = base64Encode(Uint8Array.from(input.audio));
    const body = JSON.stringify({
      ProjectId: 0,
      SubServiceType: 2,
      EngSerViceType: this.engServiceType,
      SourceType: 1,
      VoiceFormat: 'wav',
      Data: audioBase64,
      DataLen: input.audio.byteLength,
    });

    const canonicalHeaders =
      `content-type:${CONTENT_TYPE}\n` +
      `host:${endpoint}\n` +
      `x-tc-action:${actionLower}\n`;
    const signedHeaders = 'content-type;host;x-tc-action';
    const hashedPayload = sha256Hex(body);
    const canonicalRequest = [
      'POST',
      '/',
      '',
      canonicalHeaders,
      signedHeaders,
      hashedPayload,
    ].join('\n');

    const stringToSign = [
      'TC3-HMAC-SHA256',
      String(timestamp),
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join('\n');

    const secretDate = hmacSha256(`TC3${this.credential.tmpSecretKey}`, date);
    const secretService = hmacSha256(secretDate, this.credential.service);
    const secretSigning = hmacSha256(secretService, 'tc3_request');
    const signature = toHex(hmacSha256(secretSigning, stringToSign));

    const authorization = `TC3-HMAC-SHA256 Credential=${this.credential.tmpSecretId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

    const requestHeaders: Record<string, string> = {
      Authorization: authorization,
      'Content-Type': CONTENT_TYPE,
      Host: endpoint,
      'X-TC-Action': action,
      'X-TC-Version': this.credential.version,
      'X-TC-Region': this.credential.region,
      'X-TC-Timestamp': String(timestamp),
    };
    if (this.credential.token && this.credential.token.trim().length > 0) {
      requestHeaders['X-TC-Token'] = this.credential.token;
    }

    const signal = this.signalProvider?.();
    const response = isElectronRuntime()
      ? await postTencentAsrWithNodeHttps({
          endpoint,
          headers: requestHeaders,
          body,
          signal,
        })
      : await postTencentAsrWithFetch({
          endpoint,
          headers: requestHeaders,
          body,
          signal,
        });

    const payload = response.payload;

    const responseError = payload?.Response?.Error;
    if (!response.ok || responseError) {
      const code = isRecord(responseError)
        ? (responseError.Code as string | undefined)
        : undefined;
      const message = isRecord(responseError)
        ? String(
            responseError.Message ?? 'Tencent sentence recognition failed.'
          )
        : 'Tencent sentence recognition failed.';
      throw createTencentAsrError(response.status, message, code);
    }

    const fallbackSeconds = estimateUsageSeconds(input);
    return {
      text: payload?.Response?.Result ?? '',
      providerRequestId: payload?.Response?.RequestId,
      usageSeconds: resolveDurationFromResponse(payload ?? {}, fallbackSeconds),
    };
  }
}
