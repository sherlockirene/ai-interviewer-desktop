/** 中文：Qwen-TTS 单次协议；BYOK/Server 仅通过上下文提供不同认证材料。 */
import { normalizeDashScopeNativeBaseUrl } from 'shared/providers/dashScopeBaseUrl';
import {
  ALIYUN_TTS_SERVICE_ID,
  getTtsService,
  isAliyunTtsModelSupported,
} from 'shared/tts/providerCapabilities';
import { getTtsVoicesForModel } from 'shared/tts/serviceModelSupport';
import type {
  TtsAdapterContext,
  TtsProviderAdapter,
} from './ttsProviderAdapter';

const MAX_AUDIO_BYTES = 10 * 1024 * 1024;
const failure = (reason: string) => ({
  code: 'provider_not_configured',
  reason,
});

/** 中文：阿里云协议将自身支持的认证来源翻译成请求头，拒绝来源错配。 */
const resolveAliyunHeaders = (
  /** 中文：被冻结的路由声明本次请求所属认证来源。 */
  route: TtsAdapterContext['route'],
  /** 中文：公共执行器准备的 Preload 内认证材料。 */
  authentication: TtsAdapterContext['authentication']
): Record<string, string> => {
  if (route.source !== authentication.source)
    throw failure('tts_provider_auth_invalid');
  if (authentication.source === 'byok') {
    const apiKey = authentication.credentialFields.apiKey?.trim();
    if (!apiKey) throw failure('missing_credentials');
    return { Authorization: `Bearer ${apiKey}` };
  }
  if (
    authentication.source === 'server' &&
    authentication.providerAuth.delivery === 'headers' &&
    authentication.providerAuth.headers &&
    Object.keys(authentication.providerAuth.headers).length > 0
  )
    return { ...authentication.providerAuth.headers };
  throw failure('tts_provider_auth_invalid');
};

/** 中文：限额读取音频，拒绝重定向和签名地址外的任意资源，不转发 API Key。 */
const readAudio = async (
  fetcher: typeof fetch,
  address: string,
  signal?: AbortSignal
): Promise<ArrayBuffer> => {
  const url = new URL(address);
  if (
    !/^dashscope-result-[a-z0-9-]+\.oss-[a-z0-9-]+\.aliyuncs\.com$/.test(
      url.hostname
    ) ||
    !['https:', 'http:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.port
  )
    throw failure('tts_audio_url_invalid');
  url.protocol = 'https:';
  const response = await fetcher(url.toString(), {
    signal,
    redirect: 'error',
    credentials: 'omit',
  });
  if (
    !response.ok ||
    Number(response.headers.get('content-length')) > MAX_AUDIO_BYTES ||
    !response.body
  )
    throw failure('tts_audio_download_failed');
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      length += chunk.value.byteLength;
      if (length > MAX_AUDIO_BYTES) {
        await reader.cancel();
        throw failure('tts_audio_too_large');
      }
      chunks.push(chunk.value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  if (
    length < 44 ||
    String.fromCharCode(...bytes.slice(0, 4)) !== 'RIFF' ||
    String.fromCharCode(...bytes.slice(8, 12)) !== 'WAVE'
  )
    throw failure('tts_audio_invalid');
  return bytes.buffer;
};

/** 中文：解析 Provider 内嵌 WAV，分配前限制 base64 大小并验证音频头。 */
const readInlineAudio = (
  /** 中文：供应商返回的标准 base64 音频字符串。 */
  data: string
): ArrayBuffer => {
  if (data.length > Math.ceil(MAX_AUDIO_BYTES / 3) * 4)
    throw failure('tts_audio_too_large');
  if (
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(
      data
    )
  )
    throw failure('tts_audio_invalid');
  const bytes = Uint8Array.from(atob(data), character =>
    character.charCodeAt(0)
  );
  if (
    bytes.length < 44 ||
    bytes.length > MAX_AUDIO_BYTES ||
    String.fromCharCode(...bytes.slice(0, 4)) !== 'RIFF' ||
    String.fromCharCode(...bytes.slice(8, 12)) !== 'WAVE'
  )
    throw failure('tts_audio_invalid');
  return bytes.buffer;
};

/** 中文：注入网络边界用于确定性测试，默认使用现有 Preload fetch。 */
export const createAliyunTtsAdapter = (
  fetcher: typeof fetch = fetch,
  /** 中文：协议兼容的注册身份；默认真实阿里云，Mock 保留自己的计费路由。 */
  providerId = 'aliyun'
): TtsProviderAdapter => ({
  providerId,
  serviceId: ALIYUN_TTS_SERVICE_ID,
  estimateCharacters: intent =>
    Array.from(intent.text).reduce(
      (total, character) => total + (/\p{Script=Han}/u.test(character) ? 2 : 1),
      0
    ),
  validate: (intent, route) => {
    const service = getTtsService(providerId, ALIYUN_TTS_SERVICE_ID);
    if (!service) throw failure('tts_service_not_supported');
    if (
      !service.sources.includes(route.source) ||
      route.providerId !== providerId ||
      route.serviceId !== ALIYUN_TTS_SERVICE_ID ||
      !isAliyunTtsModelSupported(route.model) ||
      !getTtsVoicesForModel(service, route.model).some(
        voice => voice.id === route.voiceId
      )
    )
      throw failure('tts_service_not_supported');
    if (!intent.text.trim()) throw failure('tts_text_required');
    if (Array.from(intent.text).length > 600)
      throw failure('tts_text_too_long');
  },
  synthesize: async (intent, context) => {
    const headers = resolveAliyunHeaders(context.route, context.authentication);
    const baseUrl = normalizeDashScopeNativeBaseUrl(context.route.baseUrl);
    const language =
      intent.language === 'zh'
        ? 'Chinese'
        : intent.language === 'en'
          ? 'English'
          : 'Auto';
    const response = await fetcher(
      `${baseUrl}/services/aigc/multimodal-generation/generation`,
      {
        method: 'POST',
        signal: context.signal,
        redirect: 'error',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: context.route.model,
          input: {
            text: intent.text,
            voice: context.route.voiceId,
            language_type: language,
          },
        }),
      }
    );
    if (!response.ok)
      throw {
        code:
          response.status === 401
            ? 'provider_not_configured'
            : response.status === 403
              ? 'permission_denied'
              : 'retryable',
        reason: 'tts_provider_call_failed',
      };
    const body = (await response.json()) as {
      request_id?: string;
      /** 中文：两种音频交付方式共用相同回执和大小约束。 */
      output?: { audio?: { url?: string; data?: string } };
      usage?: { characters?: number };
    };
    const quantity = body.usage?.characters;
    const usage =
      typeof quantity === 'number' && Number.isFinite(quantity) && quantity >= 0
        ? { unit: 'char' as const, quantity }
        : undefined;
    context.onUsage(usage?.quantity, body.request_id);
    const audio = body.output?.audio;
    if (!audio?.data && !audio?.url) throw failure('tts_audio_missing');
    const bytes = audio.data
      ? readInlineAudio(audio.data)
      : await readAudio(fetcher, audio.url ?? '', context.signal);
    return {
      value: { bytes, mimeType: 'audio/wav' },
      usage,
      providerRequestId: body.request_id,
    };
  },
});
