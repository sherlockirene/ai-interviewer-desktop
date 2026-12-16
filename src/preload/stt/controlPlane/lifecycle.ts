import { ipcRenderer } from 'electron';
// 中文：保留 Tencent STT 的专用控制面适配，但执行和终态由公共能力核心收口。
import { AUTH_TIMEOUT_MS } from 'preload/auth/authConfig';
import { createMeteredControlPlaneAdapter } from 'preload/controlPlane/metered/meteredControlPlaneAdapter';
import type {
  MeteredAuthorizeContext,
  MeteredFinishReason,
  MeteredOperationDescriptor,
} from 'preload/controlPlane/metered/meteredOperationDescriptor';
import type { AppError } from 'shared/appError';
import type { SttAudioInput } from 'shared/stt/types';

import { createEgressRequestDigest } from '../../ai/egress/aiEgressDigest';
import type {
  SttExecutionRequest,
  SttServerExecutionOptions,
  SttServerExecution,
} from '../../ai/request/stt/sttExecutionTypes';
import type {
  SttServerSessionExecutionInput,
  SttServerSessionFactory,
  SttServerUnaryExecutionInput,
} from '../../ai/request/stt/sttProviderRegistry';

import { mapSttProviderError } from '../errors/errorMapper';
import {
  resolveSttFinalUsage,
  resolveSttReserveUsage,
} from './sttMeteringPolicy';
import {
  TENCENT_BILLING_PROVIDER_ID,
  TENCENT_RUNTIME_PROVIDER_ID,
  type TencentRealtimeCredential,
  type TencentTempCredential,
} from './types';
import type { TencentSttOperation } from './sttMeteringPolicy';

type SttDebugStage = {
  stage:
    | 'reserve'
    | 'authorize'
    | 'provider_call'
    | 'report'
    | 'settle'
    | 'cancel'
    | 'error';
  ok: boolean;
  at: string;
  reason?: string;
};

const createClientTraceId = (): string => {
  const globalCrypto = globalThis.crypto;
  if (globalCrypto && 'randomUUID' in globalCrypto) {
    return `client-${globalCrypto.randomUUID()}`;
  }
  return `client-${Date.now()}-${Math.random().toString(16).slice(2)}`;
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

const isDevMode = (): boolean => {
  try {
    return process.env.NODE_ENV === 'development';
  } catch {
    return false;
  }
};

const writeSttDebugFile = (payload: unknown): void => {
  if (!isDevMode()) {
    return;
  }
  try {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    void ipcRenderer
      .invoke('ai:writeDebugFile', `stt-request-${timestamp}.json`, payload)
      .catch(() => {
        // Debug writing must never affect STT request execution.
      });
  } catch {
    // Debug writing must never affect STT request execution.
  }
};

const toErrorReason = (error: unknown): string => {
  if (typeof error === 'object' && error !== null) {
    const maybe = error as {
      reason?: unknown;
      code?: unknown;
      message?: unknown;
    };
    if (typeof maybe.reason === 'string') {
      return maybe.reason;
    }
    if (typeof maybe.code === 'string') {
      return maybe.code;
    }
    if (typeof maybe.message === 'string') {
      return maybe.message;
    }
  }
  return String(error);
};

const createDescriptor = (input: {
  /** 中文：本次 Tencent Server 请求的计费操作。 */
  operation: TencentSttOperation;
  reserveUnit: string;
  reserveQuantity: number;
  reserveExpiresInSeconds: number;
  requestDigest: string;
}): MeteredOperationDescriptor => ({
  domain: 'stt',
  providerType: 'STT',
  providerId: TENCENT_BILLING_PROVIDER_ID,
  operation: input.operation,
  /** 中文：长连接在 Server 侧使用会话级控制面；一句话保持原有直连语义。 */
  mode: input.operation === 'long_session' ? 'server' : 'direct',
  isServerManaged: true,
  reserve: {
    usageUnit: input.reserveUnit,
    usageQuantity: input.reserveQuantity,
    expiresInSeconds: input.reserveExpiresInSeconds,
    idempotencyKeyPrefix: 'stt-reserve',
  },
  authorize: {
    requestDigest: input.requestDigest,
  },
});

const isTencentTempCredential = (
  credential: unknown
): credential is TencentTempCredential =>
  typeof credential === 'object' &&
  credential !== null &&
  'tmpSecretId' in credential &&
  'tmpSecretKey' in credential &&
  'expiredAt' in credential &&
  'service' in credential &&
  'region' in credential &&
  'endpoint' in credential &&
  'action' in credential &&
  'version' in credential;

const isTencentRealtimeCredential = (
  credential: unknown
): credential is TencentRealtimeCredential =>
  typeof credential === 'object' &&
  credential !== null &&
  'appId' in credential &&
  'tmpSecretId' in credential &&
  'tmpSecretKey' in credential &&
  'expiredAt' in credential;

const assertTencentServerRoute = (
  /** 中文：调用方交给 Tencent Server 生命周期的冻结路由。 */
  route: SttExecutionRequest['route']
): void => {
  if (
    route.domain !== 'stt' ||
    route.providerId !== TENCENT_RUNTIME_PROVIDER_ID ||
    route.source !== 'server'
  ) {
    throw {
      code: 'provider_not_configured',
      reason: 'invalid_tencent_server_route',
    } as AppError;
  }
};

/**
 * 中文：创建 Tencent Server 的公共执行依赖。
 *
 * 公共 STT 执行器负责 reserve -> authorize -> provider -> report -> settle；
 * 这里仅装配指定操作的控制面、调试和计费策略，不返回可绕过公共链的客户端。
 */
const createTencentServerExecutionForOperation = (
  /** 中文：公共请求和 Server 控制面配置快照。 */
  input: SttServerUnaryExecutionInput,
  /** 中文：由 Service 注册决定的一句话或长连接计费操作。 */
  operation: TencentSttOperation
): SttServerExecution => {
  const request = input.request;
  const audio = request.audio;
  assertTencentServerRoute(request.route);
  const estimatedUsageSeconds = estimateUsageSeconds(audio);
  const reserveUsage = resolveSttReserveUsage({
    operation,
    estimatedUsageSeconds,
    reserveAmountFallback: input.reserveAmount,
  });
  const clientTraceId = request.requestId || createClientTraceId();
  let requestDigest = 'pending';
  let credential: TencentTempCredential | TencentRealtimeCredential | undefined;
  const descriptor = createDescriptor({
    operation,
    reserveUnit: reserveUsage.unit,
    reserveQuantity: reserveUsage.quantity,
    reserveExpiresInSeconds: input.reserveExpiresInSeconds,
    requestDigest,
  });
  let actualUsageSeconds = estimatedUsageSeconds;
  let providerRequestId = `client-egress-${clientTraceId}`;
  let usageIntentId: string | undefined;
  let traceId: string | undefined;
  const stages: SttDebugStage[] = [];
  /** 中文：保证一次公共请求只写入一份终态 Debug 文件。 */
  let debugWritten = false;
  const pushStage = (
    stage: SttDebugStage['stage'],
    ok: boolean,
    reason?: string
  ) => {
    stages.push({
      stage,
      ok,
      at: new Date().toISOString(),
      ...(reason ? { reason } : {}),
    });
  };
  const buildDebugPayload = (status: 'success' | 'error') => ({
    status,
    timestamp: new Date().toISOString(),
    providerId: TENCENT_BILLING_PROVIDER_ID,
    providerType: 'STT',
    operation,
    executionMode: 'server',
    clientTraceId,
    usageIntentId,
    traceId,
    providerRequestId,
    requestDigest,
    reserve: {
      unit: reserveUsage.unit,
      quantity: reserveUsage.quantity,
      expiresInSeconds: input.reserveExpiresInSeconds,
    },
    audio: {
      byteLength: audio.audio.byteLength,
      estimatedUsageSeconds,
    },
    provider: {
      ...(credential && 'endpoint' in credential
        ? {
            endpoint: credential.endpoint,
            action: credential.action,
            version: credential.version,
            region: credential.region,
          }
        : {
            appId:
              credential && isTencentRealtimeCredential(credential)
                ? credential.appId
                : undefined,
          }),
    },
    stages,
  });

  const baseControlPlane = createMeteredControlPlaneAdapter({
    baseUrl: input.reserveApiBaseUrl,
    timeoutMs: AUTH_TIMEOUT_MS.profile,
    authStore: input.authStore,
    controlPlaneClient: input.controlPlaneClient,
    clientTraceId,
    createRequestDigest: ({ usageIntentId }) => {
      requestDigest = createEgressRequestDigest({
        usageIntentId,
        providerType: 'STT',
        providerId: TENCENT_BILLING_PROVIDER_ID,
        operation,
        model: request.route.model ??
          (operation === 'long_session' ? '16k_zh' : 'SentenceRecognition'),
        apiUrl:
          operation === 'long_session'
            ? 'wss://asr.cloud.tencent.com/asr/v2'
            : 'https://asr.tencentcloudapi.com/',
        question: `audio_bytes:${audio.audio.byteLength}`,
      });
      return requestDigest;
    },
    getUsage: () =>
      resolveSttFinalUsage({
        operation,
        actualUsageSeconds,
        estimatedUsageSeconds,
      }),
    cancelPolicy: 'backend-cancel',
  });

  const controlPlane = {
    ...baseControlPlane,
    reserve: async (
      reserveDescriptor: MeteredOperationDescriptor,
      options?: { signal?: AbortSignal }
    ) => {
      try {
        const reserve = await baseControlPlane.reserve(
          reserveDescriptor,
          options
        );
        usageIntentId = reserve.usageIntentId;
        traceId = reserve.traceId;
        pushStage('reserve', true);
        return reserve;
      } catch (error) {
        pushStage('reserve', false, toErrorReason(error));
        throw error;
      }
    },
    authorize: async (authorizeInput: {
      descriptor: MeteredOperationDescriptor;
      usageIntentId: string;
      signal?: AbortSignal;
    }) => {
      try {
        const authorize = await baseControlPlane.authorize(authorizeInput);
        if (operation === 'long_session') {
          const tencentRealtime =
            authorize.providerAuth.credentials?.tencentRealtime;
          if (
            authorize.providerAuth.authMode !== 'tencent_asr_realtime_temp' ||
            !isTencentRealtimeCredential(tencentRealtime)
          ) {
            throw {
              code: 'provider_not_configured',
              reason: 'tencent_realtime_egress_credentials_missing',
            } as AppError;
          }
          credential = tencentRealtime;
        } else {
          const tencentTemp = authorize.providerAuth.credentials?.tencentTemp;
          if (
            authorize.providerAuth.authMode !== 'tencent_tc3_temp' ||
            !isTencentTempCredential(tencentTemp)
          ) {
            throw {
              code: 'provider_not_configured',
              reason: 'tencent_egress_credentials_missing',
            } as AppError;
          }
          credential = tencentTemp;
        }
        pushStage('authorize', true);
        return authorize;
      } catch (error) {
        pushStage('authorize', false, toErrorReason(error));
        throw error;
      }
    },
    report: async (reportInput: {
      descriptor: MeteredOperationDescriptor;
      usageIntentId: string;
      authorize: MeteredAuthorizeContext;
      providerRequestId?: string;
      finishReason: MeteredFinishReason;
      failurePhase?: 'control_plane' | 'provider_call';
      cancelReason?: 'user_interrupt' | 'timeout' | 'superseded';
    }) => {
      try {
        const report = await baseControlPlane.report(reportInput);
        pushStage('report', true);
        return report;
      } catch (error) {
        pushStage('report', false, toErrorReason(error));
        throw error;
      }
    },
    cancel: async (cancelInput: {
      descriptor: MeteredOperationDescriptor;
      usageIntentId: string;
    }) => {
      try {
        const cancel = await baseControlPlane.cancel(cancelInput);
        pushStage('cancel', true);
        return cancel;
      } catch (error) {
        pushStage('cancel', false, toErrorReason(error));
        throw error;
      }
    },
    settle: async (settleInput: {
      descriptor: MeteredOperationDescriptor;
      usageIntentId: string;
      providerRequestId?: string;
      finishReason: MeteredFinishReason;
      failurePhase?: 'control_plane' | 'provider_call';
      cancelReason?: 'user_interrupt' | 'timeout' | 'superseded';
    }) => {
      try {
        const settle = (await baseControlPlane.settle(settleInput)) as {
          ok: boolean;
          deferred?: boolean;
          error?: AppError;
        };
        if (!settle.ok && !settle.deferred) {
          throw (
            settle.error ?? {
              code: 'retryable',
              reason: 'settle_report_pending',
            }
          );
        }
        pushStage('settle', true);
        return { ok: settle.ok };
      } catch (error) {
        pushStage('settle', false, toErrorReason(error));
        throw error;
      }
    },
  };

  return {
    /** 中文：保留现有 STT reserve 用量、摘要和 Provider 绑定。 */
    descriptor,
    /** 中文：公共执行器负责按终态调用控制面；这里仅记录各阶段结果。 */
    controlPlane,
    /** 中文：Provider 失败只记录阶段，计费收口交给公共生命周期。 */
    onProviderFailure: ({ error }) => {
      pushStage('provider_call', false, toErrorReason(error));
    },
    /** 中文：公共 report/settle 完成后只转换 Tencent 错误语义。 */
    mapProviderError: ({ error }) => mapSttProviderError(error),
    /** 中文：Provider 结果在公共结算前更新真实 usage 和请求标识。 */
    onProviderResult: providerResult => {
      actualUsageSeconds = providerResult.usage?.seconds ?? actualUsageSeconds;
      providerRequestId = providerResult.providerRequestId ?? providerRequestId;
      pushStage('provider_call', true);
    },
    /** 中文：公共生命周期到达终态后统一写入 Tencent STT Debug。 */
    onLifecycleEvent: event => {
      if (
        debugWritten ||
        !['succeeded', 'failed', 'cancelled', 'timeout'].includes(event.state)
      ) {
        return;
      }
      debugWritten = true;
      if (event.state !== 'succeeded') {
        pushStage('error', false, event.errorCode);
      }
      writeSttDebugFile(
        buildDebugPayload(event.state === 'succeeded' ? 'success' : 'error')
      );
    },
  };
};

/**
 * 中文：创建 Tencent 一句话 Server 执行依赖。
 *
 * 一句话 Service 的执行形态固定为 unary；路由不再通过 operation 字段
 * 动态改变计费含义，避免把长连接误走 HTTP 一句话链路。
 */
export const createTencentServerExecution = (
  /** 中文：公共 unary 请求和 Server 控制面配置快照。 */
  input: SttServerUnaryExecutionInput
): SttServerExecution =>
  createTencentServerExecutionForOperation(input, 'onesentence');

/**
 * 中文：创建 Tencent 长连接 Server 会话工厂。
 *
 * 长连接的 operation 由 Service 注册固定为 long_session；公共执行器仍然
 * 负责唯一的 reserve、authorize、report、settle 生命周期。
 */
export const createTencentServerSessionFactory = (
  /** 中文：应用装配根提供的默认控制面参数；请求级参数可覆盖它。 */
  defaultOptions: SttServerExecutionOptions
): SttServerSessionFactory => ({
  /** 中文：该工厂只服务 Tencent 实时长连接 Service。 */
  providerId: TENCENT_RUNTIME_PROVIDER_ID,
  create: ({
    request,
    serverExecutionOptions,
  }: SttServerSessionExecutionInput): SttServerExecution =>
    createTencentServerExecutionForOperation(
      {
        request,
        ...(serverExecutionOptions ?? defaultOptions),
      },
      'long_session'
    ),
});
