// STT 执行服务解析：只校验冻结 Route 与 Registry Service，不启动请求。

import type { AppError } from 'shared/appError';
import type { SttExecutionRoute } from './sttExecutionTypes';
import type {
  SttServiceDefinition,
  SttServiceResolver,
} from './sttProviderRegistry';

/** 中文：所有 STT 公共入口都需要的最小冻结路由引用。 */
export type SttExecutionRouteReference = Pick<
  SttExecutionRoute,
  'providerId' | 'serviceId' | 'source' | 'executionKind'
>;

/**
 * 解析并校验冻结 Route 对应的 Service。
 *
 * API、unary Client 和 streaming 执行入口共享这里的来源/执行形态校验，
 * 避免每个入口分别解释 source，产生不同的错误和旁路。
 */
export const resolveSttExecutionService = (
  /** 中文：设置层或执行层已经冻结的最小 STT 路由。 */
  route: SttExecutionRouteReference,
  /** 中文：按 Provider + Service 查找协议适配器的公共 Registry。 */
  registry: SttServiceResolver
): SttServiceDefinition => {
  const providerId = route.providerId.trim().toLowerCase();
  let service: SttServiceDefinition;
  try {
    service = registry.resolve({
      providerId,
      serviceId: route.serviceId,
    });
  } catch {
    const error = new Error(
      `Unsupported STT service: ${providerId}:${route.serviceId}`
    ) as Error & AppError;
    /** 中文：未注册 Service 时不允许创建可执行能力或进入计费。 */
    error.code = 'provider_not_configured';
    /** 中文：稳定说明失败发生在 STT 运行时 Service 装配边界。 */
    error.reason = 'stt_service_not_registered';
    throw error;
  }
  if (!service.supportedSources.includes(route.source)) {
    throw {
      code: 'provider_not_configured',
      reason: 'stt_execution_source_unsupported',
    };
  }
  if (service.executionKind !== route.executionKind) {
    throw {
      code: 'provider_not_configured',
      reason: 'stt_execution_kind_unsupported',
    };
  }
  return service;
};
