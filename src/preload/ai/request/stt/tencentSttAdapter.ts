import {
  TencentAsrSentenceProvider,
  type TencentAsrSentenceProviderConfig,
} from 'lib/stt/providers/TencentAsrSentenceProvider';
import { validateTencentByokCredential } from 'preload/stt/config/tencentByokValidation';
import type { SttProvider, SttProviderResult } from 'shared/stt/types';
import type { SttProviderAdapter } from './sttProviderAdapter';
import { normalizeSttProviderResult } from './sttResultNormalizer';

/** Tencent STT Adapter 使用的 Provider 构造器。 */
export type TencentSttProviderFactory = (input: {
  /** 中文：Tencent 临时密钥和请求协议参数。 */
  credential: TencentAsrSentenceProviderConfig['credential'];
  /** 中文：本次请求使用的识别语言。 */
  language?: string;
  /** 中文：公共层注入的取消/超时信号。 */
  signal?: AbortSignal;
}) => SttProvider;

export type TencentSttAdapterOptions = {
  /** 中文：可替换的 Tencent Provider 构造器。 */
  createProvider?: TencentSttProviderFactory;
};

const defaultCreateProvider: TencentSttProviderFactory = input =>
  new TencentAsrSentenceProvider({
    credential: input.credential,
    language: input.language,
    signalProvider: () => input.signal,
  });

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isTencentCredential = (
  /** 中文：待验证的 Server 临时凭证。 */
  value: unknown
): value is TencentAsrSentenceProviderConfig['credential'] =>
  isRecord(value) &&
  typeof value.tmpSecretId === 'string' &&
  typeof value.tmpSecretKey === 'string' &&
  typeof value.expiredAt === 'string' &&
  value.service === 'asr' &&
  typeof value.region === 'string' &&
  typeof value.endpoint === 'string' &&
  typeof value.action === 'string' &&
  typeof value.version === 'string';

const createByokCredential = (
  /** 中文：设置层冻结的 Tencent BYOK 凭证配置。 */
  config: Record<string, unknown> | undefined
): TencentAsrSentenceProviderConfig['credential'] => {
  const secretId = typeof config?.secretId === 'string' ? config.secretId : '';
  const secretKey =
    typeof config?.secretKey === 'string' ? config.secretKey : '';
  if (!secretId || !secretKey) {
    throw {
      code: 'provider_not_configured',
      reason: 'tencent_stt_byok_key_required',
    };
  }
  return {
    tmpSecretId: secretId,
    tmpSecretKey: secretKey,
    token: '',
    expiredAt: new Date(Date.now() + 30 * 60_000).toISOString(),
    service: 'asr',
    region: 'ap-guangzhou',
    endpoint: 'asr.tencentcloudapi.com',
    action: 'SentenceRecognition',
    version: '2019-06-14',
  };
};

const resolveCredential = (input: {
  /** 中文：公共层传入的 STT 请求及来源路由。 */
  request: Parameters<SttProviderAdapter['transcribe']>[0]['request'];
  /** 中文：公共 Server 授权上下文。 */
  authorize?: Parameters<
    SttProviderAdapter['transcribe']
  >[0]['context']['authorize'];
}): TencentAsrSentenceProviderConfig['credential'] => {
  if (input.request.route.source === 'server') {
    const credential = input.authorize?.providerAuth.credentials?.tencentTemp;
    if (!isTencentCredential(credential)) {
      throw {
        code: 'provider_not_configured',
        reason: 'tencent_egress_credentials_missing',
      };
    }
    return credential;
  }
  return createByokCredential(input.request.route.providerConfig);
};

/** 创建 Tencent ASR 协议适配器。 */
export const createTencentSttAdapter = (
  /** 中文：可选的 Provider 构造替身。 */
  options: TencentSttAdapterOptions = {}
): SttProviderAdapter => {
  const createProvider = options.createProvider ?? defaultCreateProvider;
  return {
    /** 中文：该适配器负责 Tencent 句式识别。 */
    providerId: 'tencent-asr',
    validateCredentials: async input => {
      if (input.source === 'server') {
        return { ok: true };
      }
      const secretId =
        typeof input.credentials.secretId === 'string'
          ? input.credentials.secretId.trim()
          : '';
      const secretKey =
        typeof input.credentials.secretKey === 'string'
          ? input.credentials.secretKey.trim()
          : '';
      if (
        secretId.length < 12 ||
        secretKey.length < 24 ||
        !secretId.startsWith('AKID')
      ) {
        return {
          ok: false,
          error: { code: 'provider_not_configured' },
        };
      }
      return validateTencentByokCredential({ secretId, secretKey });
    },
    transcribe: async ({ request, context }) => {
      const providerResult: SttProviderResult = await createProvider({
        credential: resolveCredential({
          request,
          authorize: context.authorize,
        }),
        language: request.route.language,
        signal: context.signal,
      }).transcribe(request.audio);
      return {
        value: normalizeSttProviderResult(request.audio, providerResult),
        providerRequestId: providerResult.providerRequestId,
        ...(providerResult.usageSeconds !== undefined
          ? { usage: { seconds: providerResult.usageSeconds } }
          : {}),
      };
    },
  };
};
