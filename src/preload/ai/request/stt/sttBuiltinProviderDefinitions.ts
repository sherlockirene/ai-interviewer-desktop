import {
  STT_PROVIDER_CAPABILITIES,
  type SttProviderCapability,
} from 'shared/stt/providerCapabilities';
import type {
  SttProviderDefinition,
  SttProviderRuntimeRegistration,
  SttServiceDefinition,
  SttServiceRuntimeRegistration,
} from './sttProviderRegistry';

/** 中文：运行时装配根可注入的本地会话实现。 */
export type BuiltinSttProviderDefinitionOptions = {
  /** 中文：按 Service 注入的完整 Provider/Service 运行时实现描述。 */
  runtimeRegistrations: readonly SttProviderRuntimeRegistration[];
};

const normalizeId = (
  /** 中文：需要进入内置 Provider 装配索引的标识。 */
  value: string
): string => value.trim().toLowerCase();

/**
 * 中文：内置 Provider 的唯一注册描述构造器。
 *
 * 构造阶段可以共享同一个底层适配器实例，但返回结果只把绑定写入
 * 对应的 Service Definition，Registry 不再保存 Provider 级旁路映射。
 */
export const createBuiltinSttProviderDefinitions = (
  /** 中文：统一 ProviderPackage 装配根注入的 Provider/Service 实现绑定。 */
  options: BuiltinSttProviderDefinitionOptions
): readonly SttProviderDefinition[] => {
  const runtimeRegistrations = options.runtimeRegistrations;
  /** 中文：共享能力目录的规范索引，用于校验运行时注册不能静默脱离能力定义。 */
  const capabilityMap = new Map(
    Object.entries(STT_PROVIDER_CAPABILITIES).map(
      ([providerId, capability]) => [normalizeId(providerId), capability]
    )
  );
  const registrationMap = new Map<
    string,
    Map<string, SttServiceRuntimeRegistration>
  >();
  for (const registration of runtimeRegistrations) {
    const providerId = normalizeId(registration.providerId);
    if (!providerId) {
      throw new Error('STT runtime registration provider id cannot be empty');
    }
    const capability = capabilityMap.get(providerId);
    if (!capability) {
      throw new Error(
        `STT runtime registration provider is not declared: ${providerId}`
      );
    }
    if (registrationMap.has(providerId)) {
      throw new Error(`Duplicate STT runtime registration: ${providerId}`);
    }
    const serviceMap = new Map<string, SttServiceRuntimeRegistration>();
    for (const service of registration.entry.services) {
      const serviceId = normalizeId(service.serviceId);
      if (!serviceId) {
        throw new Error(
          `STT runtime registration service id cannot be empty: ${providerId}`
        );
      }
      if (
        !capability.services.some(
          item => normalizeId(item.serviceId) === serviceId
        )
      ) {
        throw new Error(
          `STT runtime registration service is not declared: ${providerId}:${serviceId}`
        );
      }
      if (serviceMap.has(serviceId)) {
        throw new Error(
          `Duplicate STT runtime service registration: ${providerId}:${serviceId}`
        );
      }
      serviceMap.set(serviceId, service);
    }
    registrationMap.set(providerId, serviceMap);
  }

  const createServices = (
    /** 中文：服务所属的 Provider 标识。 */
    providerId: string,
    /** 中文：共享能力表中该 Provider 的服务能力列表。 */
    capability: SttProviderCapability,
    /** 中文：该 Provider 按 Service 组织的运行时实现绑定。 */
    bindings: Map<string, SttServiceRuntimeRegistration>
  ): readonly SttServiceDefinition[] =>
    capability.services
      .map(service => {
        const binding = bindings.get(normalizeId(service.serviceId));
        return {
          /** 中文：服务注册继承共享能力表的 Provider 标识。 */
          providerId,
          /** 中文：服务注册继承共享能力表的 Service 标识。 */
          serviceId: service.serviceId,
          /** 中文：服务注册继承共享能力表的底层执行形态。 */
          executionKind: service.executionKind,
          /** 中文：服务注册继承共享能力表允许的来源。 */
          supportedSources: service.supportedSources,
          /** 中文：服务注册继承共享能力表的 Server 计费粒度。 */
          serverBillingKind: service.serverBillingKind,
          /** 中文：服务注册继承自身的归一化、限制和计费能力。 */
          capability: service,
          ...(binding?.adapter && service.executionKind === 'unary'
            ? { adapter: binding.adapter }
            : {}),
          ...(binding?.serverExecutionFactory && service.serverBillingKind
            ? { serverExecutionFactory: binding.serverExecutionFactory }
            : {}),
          ...(binding?.streamingAdapter && service.executionKind === 'streaming'
            ? { streamingAdapter: binding.streamingAdapter }
            : {}),
          ...(binding?.serverSessionFactory &&
          service.executionKind === 'streaming' &&
          service.supportedSources.includes('server')
            ? { serverSessionFactory: binding.serverSessionFactory }
            : {}),
          ...(binding?.sessionAdapter &&
          service.executionKind === 'local_session'
            ? {
                sessionAdapter: binding.sessionAdapter.adapter,
                ...(binding.sessionAdapter.eventProjector
                  ? { eventProjector: binding.sessionAdapter.eventProjector }
                  : {}),
                ...(binding.sessionAdapter.extensions
                  ? { sessionExtensions: binding.sessionAdapter.extensions }
                  : {}),
              }
            : {}),
          ...(binding?.storedAudioAdapter &&
          service.storedAudio.executionKind === 'provider_native'
            ? { storedAudioAdapter: binding.storedAudioAdapter }
            : {}),
          ...(binding?.storedAudioServerExecutionFactory &&
          service.storedAudio.executionKind === 'provider_native' &&
          service.supportedSources.includes('server')
            ? {
                storedAudioServerExecutionFactory:
                  binding.storedAudioServerExecutionFactory,
              }
            : {}),
        };
      })
      .filter(service => {
        /** 中文：Provider 原生文件能力必须绑定自己的文件 Adapter；缺失时
         * 不能回退到公共文件协议，否则会把能力声明和实际请求形态悄悄改写。 */
        const hasStoredAudioBinding =
          service.capability.storedAudio.executionKind !== 'provider_native' ||
          (Boolean(service.storedAudioAdapter) &&
            (!service.supportedSources.includes('server') ||
              Boolean(service.storedAudioServerExecutionFactory)));
        const hasRuntimeBinding =
          service.executionKind === 'unary'
            ? Boolean(service.adapter) &&
              (!service.supportedSources.includes('server') ||
                Boolean(service.serverExecutionFactory))
            : service.executionKind === 'local_session'
              ? Boolean(service.sessionAdapter)
              : Boolean(service.streamingAdapter) &&
                (!service.supportedSources.includes('server') ||
                  Boolean(service.serverSessionFactory));

        if (!hasRuntimeBinding || !hasStoredAudioBinding) {
          if (service.capability.runtimeBinding !== 'optional') {
            // 中文：核心能力缺少运行时实现必须在装配阶段失败，禁止能力被
            // 静默过滤后，设置层生成实际不可执行的路由。
            throw new Error(
              `STT runtime binding is required: ${service.providerId}:${service.serviceId}`
            );
          }
          // 中文：macOS 和开发 Mock 等显式可选能力仍允许等待运行时注入。
          return false;
        }
        return true;
      });

  return Object.entries(STT_PROVIDER_CAPABILITIES).flatMap(
    ([providerId, capability]) => {
      const bindings =
        registrationMap.get(normalizeId(providerId)) ?? new Map();
      const services = createServices(providerId, capability, bindings);
      if (services.length === 0) {
        // 中文：没有运行时适配器的本地 Service 不进入默认 Registry，避免启动即得到不可执行项。
        return [];
      }
      return {
        /** 中文：Provider 标识来自共享能力定义，不在 Registry 再维护清单。 */
        providerId,
        /** 中文：同一 Provider 的各项 Service 统一从能力描述生成。 */
        services,
      };
    }
  );
};
