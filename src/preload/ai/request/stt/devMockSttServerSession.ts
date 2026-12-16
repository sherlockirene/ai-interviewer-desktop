import { AUTH_TIMEOUT_MS } from 'preload/auth/authConfig';
import type { AuthSessionStore } from 'preload/auth/session/authSessionStore';
import type { ControlPlaneRequestExecutor } from 'preload/controlPlane/client/controlPlaneTypes';
import { createMeteredControlPlaneAdapter } from 'preload/controlPlane/metered/meteredControlPlaneAdapter';
import type { MeteredOperationDescriptor } from 'preload/controlPlane/metered/meteredOperationDescriptor';

import { createEgressRequestDigest } from '../../egress/aiEgressDigest';
import { createClientTraceId } from '../aiRequestHelpers';
import type {
  SttProviderResult,
  SttServerExecution,
} from './sttExecutionTypes';
import type {
  SttServerSessionExecutionInput,
  SttServerSessionFactory,
} from './sttProviderRegistry';

/** 中文：开发 mock STT Server 会话工厂的公共装配参数。 */
export type DevMockSttServerSessionFactoryOptions = {
  /** 中文：Server reserve、authorize、report、settle 的控制面地址。 */
  reserveApiBaseUrl: string;
  /** 中文：mock 会话的保底预留点数，避免依赖生产 Provider 定价。 */
  reserveAmount: number;
  /** 中文：Server 预留的最长有效期，单位为秒。 */
  reserveExpiresInSeconds: number;
  /** 中文：当前登录用户的认证会话。 */
  authStore?: AuthSessionStore;
  /** 中文：支持自动刷新认证会话的控制面请求执行器。 */
  controlPlaneClient?: ControlPlaneRequestExecutor;
  /** 中文：公共控制面请求超时时间，单位为毫秒。 */
  timeoutMs?: number;
};

/** 中文：创建开发 mock Server STT 长连接的计费工厂。 */
export const createDevMockSttServerSessionFactory = (
  /** 中文：控制面和预留策略的装配配置。 */
  options: DevMockSttServerSessionFactoryOptions
): SttServerSessionFactory => ({
  /** 中文：该工厂只为开发 mock STT Provider 创建 Server 会话。 */
  providerId: 'aliyun-stt-mock',
  create: ({ request }: SttServerSessionExecutionInput): SttServerExecution => {
    const clientTraceId = createClientTraceId();
    const model = request.route.model;
    let actualUsageSeconds = 1;
    const observeUsage = (usage: SttProviderResult['usage']): void => {
      /** 中文：Provider 用量只增不减，避免迟到事件覆盖更大的累计值。 */
      const seconds = usage?.seconds;
      if (
        typeof seconds === 'number' &&
        Number.isFinite(seconds) &&
        seconds > actualUsageSeconds
      ) {
        actualUsageSeconds = seconds;
      }
    };
    const descriptor: MeteredOperationDescriptor = {
      /** 中文：mock 会话继续使用公共 STT 能力域。 */
      domain: 'stt',
      /** 中文：控制面计费使用的能力类型。 */
      providerType: 'STT',
      /** 中文：本次冻结后实际执行的 mock Provider。 */
      providerId: request.route.providerId,
      /** 中文：长连接会话的稳定计费操作名称。 */
      operation: 'recognize_session',
      /** 中文：设置层冻结的 mock 模型。 */
      model,
      /** 中文：该会话使用平台 Server 计费来源。 */
      mode: 'server',
      /** 中文：必须进入公共 reserve/authorize/report/settle 链。 */
      isServerManaged: true,
      reserve: {
        /** 中文：测试会话按秒记录实际用量单位。 */
        usageUnit: 'second',
        /** 中文：打开会话时至少预留一秒。 */
        usageQuantity: 1,
        /** 中文：mock 不依赖真实 Provider 定价，使用配置的保底点数。 */
        reservedAmount: options.reserveAmount,
        /** 中文：Server 预留的最大生命周期，单位为秒。 */
        expiresInSeconds: options.reserveExpiresInSeconds,
        /** 中文：每个 mock 会话独立生成 reserve 幂等键。 */
        idempotencyKeyPrefix: 'stt-mock-session',
      },
      authorize: {
        /** 中文：绑定当前会话身份和固定 mock 请求摘要。 */
        requestDigest: `pending:${request.requestId}`,
      },
    };
    const controlPlane = createMeteredControlPlaneAdapter({
      /** 中文：公共控制面 API 地址。 */
      baseUrl: options.reserveApiBaseUrl,
      /** 中文：控制面请求超时预算，单位为毫秒。 */
      timeoutMs: options.timeoutMs ?? AUTH_TIMEOUT_MS.profile,
      /** 中文：传递登录态让 Server 计费与当前账户绑定。 */
      authStore: options.authStore,
      /** 中文：复用全局控制面 token 刷新和错误重试。 */
      controlPlaneClient: options.controlPlaneClient,
      /** 中文：本次 mock 会话的客户端链路标识。 */
      clientTraceId,
      createRequestDigest: ({ descriptor: boundDescriptor, usageIntentId }) =>
        createEgressRequestDigest({
          /** 中文：授权摘要绑定 mock STT 的能力类型。 */
          providerType: boundDescriptor.providerType,
          /** 中文：授权摘要绑定 mock STT Provider。 */
          providerId: boundDescriptor.providerId,
          /** 中文：授权摘要绑定公共长会话操作。 */
          operation: boundDescriptor.operation,
          /** 中文：授权摘要绑定 Server 预留意图。 */
          usageIntentId,
          /** 中文：授权摘要绑定设置层冻结模型。 */
          model: boundDescriptor.model ?? '',
          /** 中文：mock endpoint 名称只用于摘要，不让公共层解析协议。 */
          apiUrl: 'mock-stt-session',
          /** 中文：授权摘要绑定本次请求身份，避免跨会话复用。 */
          question: `session:${request.requestId}`,
        }),
      getUsage: () => ({
        /** 中文：控制面按整数秒计量，累计时长向上取整避免低报。 */
        unit: 'second',
        quantity: Math.ceil(actualUsageSeconds),
      }),
    });
    return {
      descriptor,
      controlPlane,
      onProviderResult: result => {
        /** 中文：只从 Provider 结果读取真实用量，不因取消回滚已发生消耗。 */
        observeUsage(result.usage);
      },
      onProviderUsage: usage => {
        /** 中文：事件和取消前快照都更新累计用量，确保已消费不被回收。 */
        observeUsage(usage);
      },
    };
  },
});
