/** 中文：设置与执行共同校验服务身份及独立资源版本。 */
import type { LocalTtsStatusByService } from './ipc';
import type { TtsServiceCapability } from './providerCapabilities';
export const isLocalTtsServiceReady = (
  /** 中文：本次请求的明确服务声明。 */
  service: TtsServiceCapability,
  /** 中文：按 Provider/Service 隔离的最新探测结果。 */
  statuses: LocalTtsStatusByService
): boolean => {
  const status = statuses[`${service.providerId}:${service.serviceId}`];
  return Boolean(
    service.resourceVersion &&
      status?.ready &&
      status.resourceVersion === service.resourceVersion
  );
};
