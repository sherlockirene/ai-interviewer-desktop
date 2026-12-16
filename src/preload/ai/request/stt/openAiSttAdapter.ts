import { OpenAiSttProvider } from 'lib/stt/providers/OpenAiSttProvider';
import type { SttProvider } from 'shared/stt/types';
import type { SttProviderAdapter } from './sttProviderAdapter';
import { normalizeSttProviderResult } from './sttResultNormalizer';

/** OpenAI STT 原生 Provider 的构造参数。 */
export type OpenAiSttProviderFactory = (input: {
  /** 中文：BYOK 或 Server 授权后得到的 Provider 密钥。 */
  apiKey: string;
  /** 中文：本次请求使用的模型。 */
  model?: string;
  /** 中文：本次请求使用的 Provider 基础地址。 */
  baseUrl?: string;
  /** 中文：本次请求使用的识别语言。 */
  language?: string;
  /** 中文：公共层注入的取消/超时信号。 */
  signal?: AbortSignal;
}) => SttProvider;

type OpenAiSttAdapterOptions = {
  /** 中文：可替换的原生 Provider 构造器，测试和运行时均可注入。 */
  createProvider?: OpenAiSttProviderFactory;
};

const defaultCreateProvider: OpenAiSttProviderFactory = input =>
  new OpenAiSttProvider({
    apiKey: input.apiKey,
    model: input.model,
    baseUrl: input.baseUrl,
    language: input.language,
    signalProvider: () => input.signal,
  });

const readServerApiKey = (input: {
  /** 中文：公共 Server 授权上下文携带的 Provider 请求头。 */
  headers?: Record<string, string>;
}): string => {
  const authorization = input.headers?.Authorization;
  if (!authorization) {
    return '';
  }
  return authorization.replace(/^Bearer\s+/i, '').trim();
};

const readRouteConfigString = (input: {
  /** 中文：设置边界冻结的 Provider 专属配置；公共执行层不解析其中字段。 */
  config: Readonly<Record<string, unknown>> | undefined;
  /** 中文：当前 OpenAI 适配器需要读取的配置字段名。 */
  key: 'apiKey' | 'baseUrl';
}): string => {
  const value = input.config?.[input.key];
  return typeof value === 'string' ? value.trim() : '';
};

/** 创建 OpenAI STT 协议适配器。 */
export const createOpenAiSttAdapter = (
  /** 中文：可选的 Provider 构造替身。 */
  options: OpenAiSttAdapterOptions = {}
): SttProviderAdapter => {
  const createProvider = options.createProvider ?? defaultCreateProvider;
  return {
    /** 中文：该适配器负责 OpenAI STT。 */
    providerId: 'openai',
    validateCredentials: async input => {
      if (input.source === 'server') {
        return { ok: true };
      }
      const apiKey =
        typeof input.credentials.apiKey === 'string'
          ? input.credentials.apiKey.trim()
          : '';
      return apiKey
        ? { ok: true }
        : {
            ok: false,
            error: {
              code: 'provider_not_configured',
              reason: 'openai_stt_byok_key_required',
            },
          };
    },
    transcribe: async ({ request, context }) => {
      const isServerRoute = request.route.source === 'server';
      const apiKey = isServerRoute
        ? readServerApiKey({
            headers: context.authorize?.providerAuth.headers,
          })
        : readRouteConfigString({
            config: request.route.providerConfig,
            key: 'apiKey',
          });
      if (!apiKey) {
        throw {
          code: 'provider_not_configured',
          reason: 'openai_stt_byok_key_required',
        };
      }
      const baseUrl = isServerRoute
        ? undefined
        : readRouteConfigString({
            config: request.route.providerConfig,
            key: 'baseUrl',
          }) || undefined;
      const providerResult = createProvider({
        apiKey,
        model: request.route.model,
        baseUrl,
        language: request.route.language,
        signal: context.signal,
      });
      const rawResult = await providerResult.transcribe(request.audio);
      return {
        value: normalizeSttProviderResult(request.audio, rawResult),
        providerRequestId: rawResult.providerRequestId,
        ...(rawResult.usageSeconds !== undefined
          ? { usage: { seconds: rawResult.usageSeconds } }
          : {}),
      };
    },
  };
};
