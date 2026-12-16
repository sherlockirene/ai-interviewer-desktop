import type {
  MeteredControlPlane,
  MeteredOperationDescriptor,
  MeteredProviderResult,
} from 'preload/controlPlane/metered/meteredOperationDescriptor';
/** 中文：三来源共用一次合成；公共 Operation 拥有取消、超时和计费终态。 */
import { freezeAiCapabilityRoute } from 'shared/ai/capabilityRoute';
import type { ByokRuntimeCredentialPayload } from 'shared/secrets/types';
import type { SpeechAudio, TtsSynthesisRequest } from 'shared/tts/types';
import { executeAiCapabilityOperation } from '../aiCapabilityExecution';
import type { TtsAdapterAuthentication } from './ttsProviderAdapter';
import type { TtsProviderRegistry } from './ttsProviderRegistry';

/** 中文：来源准备复用现有安全凭据和控制面，协议 Adapter 不拥有计费。 */
export type TtsExecutionDependencies = {
  /** 中文：按冻结服务身份解析协议 Adapter。 */
  registry: Pick<TtsProviderRegistry, 'resolve'>;
  resolveCredential: (
    /** 中文：凭据归属的 Provider 标识。 */
    providerId: string,
    /** 中文：安全凭据档案标识，不是凭据内容。 */
    profileId: string,
    /** 中文：本次选择的精确凭据标识。 */
    credentialId: string,
    /** 中文：设置中冻结的 API 基础地址。 */
    baseUrl: string
  ) => Promise<ByokRuntimeCredentialPayload | null>;
  createControlPlane?: (
    /** 中文：传给现有 Server 控制面适配器的实时回执读取器。 */
    input: {
      /** 中文：本次合成的稳定请求关联键。 */
      requestKey: string;
      /** 中文：读取当前有效的 Provider 字符用量，缺失时返回 undefined。 */
      getUsage: () => { unit: 'char'; quantity: number } | undefined;
      /** 中文：读取 Provider 原生请求标识，不伪造缺失值。 */
      getProviderRequestId: () => string | undefined;
      /** 中文：区分 Provider 实报与客户端字符估算。 */
      getUsageSource: () => 'provider_response' | 'estimated';
    }
  ) => MeteredControlPlane;
};

/** 中文：执行一条冻结合成请求，不播放音频、不改变题目或设置。 */
export const executeTtsSynthesis = async (
  /** 中文：包含业务文字、冻结服务路由和稳定请求身份的序列化请求。 */
  request: TtsSynthesisRequest,
  /** 中文：由应用组合根注入的 Adapter、安全凭据和控制面依赖。 */
  dependencies: TtsExecutionDependencies,
  /** 中文：由公共执行生命周期传播的取消信号。 */
  signal?: AbortSignal
) => {
  if (!request?.route || !request.intent)
    throw { code: 'provider_not_configured', reason: 'tts_request_invalid' };
  const route = freezeAiCapabilityRoute(request.route);
  const intent = Object.freeze({ ...request.intent });
  if (typeof intent.text !== 'string' || !intent.text.trim())
    throw { code: 'provider_not_configured', reason: 'tts_text_required' };
  if (
    !request.requestKey?.trim() ||
    route.domain !== 'tts' ||
    !['byok', 'server', 'local'].includes(route.source) ||
    ![
      route.providerId,
      route.serviceId,
      route.model,
      route.voiceId,
      route.selectionKey,
    ].every(value => typeof value === 'string' && value.trim()) ||
    typeof route.baseUrl !== 'string'
  )
    throw { code: 'provider_not_configured', reason: 'tts_request_invalid' };
  const adapter = dependencies.registry.resolve(route);
  adapter.validate(intent, route);
  let runtimeRoute = route;
  let byokCredentialFields: Readonly<Record<string, string>> | undefined;
  if (route.source === 'byok') {
    if (!route.secretsProfileId || !route.credentialId)
      throw {
        code: 'provider_not_configured',
        reason: 'missing_frozen_byok_credential_reference',
      };
    const credential = await dependencies.resolveCredential(
      route.providerId,
      route.secretsProfileId,
      route.credentialId,
      route.baseUrl
    );
    if (
      !credential ||
      !Object.keys(credential.credentialFields).length ||
      Object.values(credential.credentialFields).some(
        value => typeof value !== 'string' || !value.trim()
      )
    )
      throw { code: 'provider_not_configured', reason: 'missing_credentials' };
    runtimeRoute = freezeAiCapabilityRoute({
      ...route,
      baseUrl: credential.baseUrl,
    });
    byokCredentialFields = credential.credentialFields;
  }
  const estimatedCharacters =
    adapter.estimateCharacters?.(intent) ?? Array.from(intent.text).length;
  let actualUsage: { unit: 'char'; quantity: number } | undefined;
  let providerRequestId: string | undefined;
  const captureProviderReceipt = (
    /** 中文：Provider 归一化结果中的原始用量字段。 */
    usage: MeteredProviderResult<SpeechAudio>['usage'],
    /** 中文：Provider 可选的原生请求标识。 */
    requestId?: string
  ): void => {
    if (
      usage?.unit === 'char' &&
      typeof usage.quantity === 'number' &&
      Number.isFinite(usage.quantity) &&
      usage.quantity >= 0
    )
      actualUsage = { unit: 'char', quantity: usage.quantity };
    if (typeof requestId === 'string' && requestId.trim())
      providerRequestId = requestId;
  };
  const descriptor: MeteredOperationDescriptor = {
    domain: 'tts',
    providerType: 'TTS',
    providerId: route.providerId,
    operation: 'synthesize_speech',
    model: route.model,
    mode:
      route.source === 'local'
        ? 'local'
        : route.source === 'server'
          ? 'server'
          : 'direct',
    isServerManaged: route.source === 'server',
    reserve: {
      usageUnit: 'char',
      usageQuantity: estimatedCharacters,
      expiresInSeconds: 300,
      idempotencyKeyPrefix: 'tts-reserve',
    },
    authorize: { requestDigest: 'pending' },
  };
  const controlPlane =
    route.source === 'server'
      ? dependencies.createControlPlane?.({
          requestKey: request.requestKey,
          getUsage: () =>
            actualUsage ?? { unit: 'char', quantity: estimatedCharacters },
          getProviderRequestId: () => providerRequestId,
          getUsageSource: () =>
            actualUsage !== undefined ? 'provider_response' : 'estimated',
        })
      : undefined;
  return executeAiCapabilityOperation<SpeechAudio>({
    executionContext: {
      domain: 'tts',
      operation: 'synthesize_speech',
      providerId: route.providerId,
      model: route.model,
      source: route.source,
      requestKey: request.requestKey,
      scopeKey: request.scopeKey,
    },
    descriptor,
    controlPlane,
    signal,
    timeoutMs: adapter.timeoutMs ?? 30_000,
    usageUnit: 'char',
    estimatedUsage: { unit: 'char', quantity: estimatedCharacters },
    onProviderResult: result => {
      captureProviderReceipt(result.usage, result.providerRequestId);
    },
    executeProvider: context => {
      let authentication: TtsAdapterAuthentication;
      if (route.source === 'byok') {
        authentication = {
          source: 'byok',
          credentialFields: byokCredentialFields ?? {},
        };
      } else if (route.source === 'server') {
        if (!context.authorize)
          throw {
            code: 'provider_not_configured',
            reason: 'tts_server_authorization_required',
          };
        authentication = {
          source: 'server',
          providerAuth: context.authorize.providerAuth,
        };
      } else {
        authentication = { source: 'local' };
      }
      return adapter.synthesize(intent, {
        route: freezeAiCapabilityRoute({
          ...runtimeRoute,
          baseUrl: context.authorize?.binding?.endpoint ?? runtimeRoute.baseUrl,
        }),
        authentication,
        signal: context.signal,
        requestKey: request.requestKey,
        priority: request.priority,
        onUsage: (quantity, id) =>
          captureProviderReceipt(
            typeof quantity === 'number'
              ? { unit: 'char', quantity }
              : undefined,
            id
          ),
      });
    },
  });
};
