import type { SttServiceDefinition } from './sttProviderRegistry';

const normalizeId = (
  /** 中文：需要用于校验和错误定位的 Provider 或 Service 标识。 */
  value: string
): string => value.trim().toLowerCase();

const sameStringSet = (
  /** 中文：注册描述声明的字符串集合。 */
  left: readonly string[],
  /** 中文：能力描述声明的字符串集合。 */
  right: readonly string[]
): boolean => {
  const leftSet = new Set(left);
  const rightSet = new Set(right);
  return (
    leftSet.size === rightSet.size &&
    [...leftSet].every(value => rightSet.has(value))
  );
};

const assertServiceCapabilityConsistency = (
  /** 中文：待注册的 Service 描述。 */
  service: SttServiceDefinition,
  /** 中文：归一化后的 Provider 标识，用于错误定位。 */
  providerId: string,
  /** 中文：归一化后的 Service 标识，用于错误定位。 */
  serviceId: string
): void => {
  if (normalizeId(service.capability.serviceId) !== serviceId) {
    throw new Error(
      `STT service capability id mismatch: ${providerId}:${serviceId}`
    );
  }
  if (service.capability.executionKind !== service.executionKind) {
    throw new Error(
      `STT service capability execution mismatch: ${providerId}:${serviceId}`
    );
  }
  if (
    !sameStringSet(
      service.supportedSources,
      service.capability.supportedSources
    )
  ) {
    throw new Error(
      `STT service capability sources mismatch: ${providerId}:${serviceId}`
    );
  }
  if (service.serverBillingKind !== service.capability.serverBillingKind) {
    throw new Error(
      `STT service capability billing mismatch: ${providerId}:${serviceId}`
    );
  }
};

const assertServiceSourceBillingConsistency = (
  /** 中文：待注册的 Service 描述。 */
  service: SttServiceDefinition,
  /** 中文：归一化后的 Provider 标识，用于错误定位。 */
  providerId: string,
  /** 中文：归一化后的 Service 标识，用于错误定位。 */
  serviceId: string
): void => {
  const supportsServer = service.supportedSources.includes('server');

  if (
    service.executionKind === 'local_session' &&
    !sameStringSet(service.supportedSources, ['local'])
  ) {
    throw new Error(
      `STT local_session service only supports local source: ${providerId}:${serviceId}`
    );
  }

  if (!supportsServer && service.serverBillingKind !== null) {
    throw new Error(
      `STT non-server service cannot declare Server billing: ${providerId}:${serviceId}`
    );
  }

  if (
    !supportsServer &&
    service.capability.storedAudio.serverBillingKind !== null
  ) {
    throw new Error(
      `STT non-server service cannot declare stored audio Server billing: ${providerId}:${serviceId}`
    );
  }

  if (supportsServer && service.serverBillingKind === null) {
    throw new Error(
      `STT Server service must declare billing: ${providerId}:${serviceId}`
    );
  }

  if (
    supportsServer &&
    service.capability.storedAudio.serverBillingKind === null
  ) {
    throw new Error(
      `STT Server service must declare stored audio billing: ${providerId}:${serviceId}`
    );
  }

  if (
    supportsServer &&
    service.executionKind === 'unary' &&
    service.serverBillingKind !== 'per_request'
  ) {
    throw new Error(
      `STT unary Server service requires per_request billing: ${providerId}:${serviceId}`
    );
  }
};

const assertBindingProviderId = (
  /** 中文：注册描述中需要校验的运行时绑定的 Provider 标识。 */
  bindingProviderId: string,
  /** 中文：绑定类型名称，用于快速定位装配错误。 */
  bindingName: string,
  /** 中文：Service 归属的 Provider 标识。 */
  providerId: string,
  /** 中文：Service 归属的 Service 标识。 */
  serviceId: string
): void => {
  if (normalizeId(bindingProviderId) !== providerId) {
    throw new Error(
      `STT service ${bindingName} mismatch: ${providerId}:${serviceId}`
    );
  }
};

/**
 * 中文：校验一个 Service 的身份、能力、来源计费和运行时绑定。
 *
 * Registry 只负责索引和解析；所有 Service 定义约束集中在这里，新增
 * Provider 或 Service 时不会把校验规则重新散落到注册表循环中。
 */
export const validateSttServiceDefinition = (
  /** 中文：待注册的完整 Service 定义。 */
  service: SttServiceDefinition,
  /** 中文：已经归一化的 Service 所属 Provider 标识。 */
  providerId: string,
  /** 中文：已经归一化的 Service 标识。 */
  serviceId: string
): void => {
  assertServiceCapabilityConsistency(service, providerId, serviceId);
  assertServiceSourceBillingConsistency(service, providerId, serviceId);

  if (service.adapter) {
    assertBindingProviderId(
      service.adapter.providerId,
      'adapter',
      providerId,
      serviceId
    );
    if (service.executionKind !== 'unary') {
      throw new Error(
        `STT service unary adapter shape mismatch: ${providerId}:${serviceId}`
      );
    }
  }
  if (service.executionKind === 'unary' && !service.adapter) {
    throw new Error(
      `STT unary service requires adapter: ${providerId}:${serviceId}`
    );
  }

  if (service.streamingAdapter) {
    assertBindingProviderId(
      service.streamingAdapter.providerId,
      'streamingAdapter',
      providerId,
      serviceId
    );
    if (service.executionKind !== 'streaming') {
      throw new Error(
        `STT service streaming adapter shape mismatch: ${providerId}:${serviceId}`
      );
    }
  }
  if (service.executionKind === 'streaming' && !service.streamingAdapter) {
    throw new Error(
      `STT streaming service requires session adapter: ${providerId}:${serviceId}`
    );
  }

  if (service.sessionAdapter && service.executionKind !== 'local_session') {
    throw new Error(
      `STT local session adapter shape mismatch: ${providerId}:${serviceId}`
    );
  }
  if (service.executionKind === 'local_session' && !service.sessionAdapter) {
    throw new Error(
      `STT local session service requires session adapter: ${providerId}:${serviceId}`
    );
  }
  if (
    service.executionKind === 'local_session' &&
    typeof service.sessionAdapter?.sendAudio !== 'function'
  ) {
    throw new Error(
      `STT local session service requires sendAudio: ${providerId}:${serviceId}`
    );
  }

  if (
    service.capability.storedAudio.executionKind === 'provider_native' &&
    !service.storedAudioAdapter
  ) {
    throw new Error(
      `STT provider-native stored audio service requires adapter: ${providerId}:${serviceId}`
    );
  }
  if (service.eventProjector && service.executionKind !== 'local_session') {
    throw new Error(
      `STT session event projector shape mismatch: ${providerId}:${serviceId}`
    );
  }
  if (service.eventProjector && !service.sessionAdapter) {
    throw new Error(
      `STT session event projector requires session adapter: ${providerId}:${serviceId}`
    );
  }

  if (service.serverExecutionFactory) {
    assertBindingProviderId(
      service.serverExecutionFactory.providerId,
      'serverExecutionFactory',
      providerId,
      serviceId
    );
    if (service.executionKind !== 'unary') {
      throw new Error(
        `STT service server execution factory shape mismatch: ${providerId}:${serviceId}`
      );
    }
  }
  if (service.serverSessionFactory) {
    assertBindingProviderId(
      service.serverSessionFactory.providerId,
      'serverSessionFactory',
      providerId,
      serviceId
    );
    if (service.executionKind !== 'streaming') {
      throw new Error(
        `STT service server session factory shape mismatch: ${providerId}:${serviceId}`
      );
    }
    if (!service.supportedSources.includes('server')) {
      throw new Error(
        `STT server session factory requires streaming server service: ${providerId}:${serviceId}`
      );
    }
    if (service.serverBillingKind !== 'per_session_duration') {
      throw new Error(
        `STT streaming server service requires per_session_duration billing: ${providerId}:${serviceId}`
      );
    }
  }

  if (service.storedAudioServerExecutionFactory) {
    assertBindingProviderId(
      service.storedAudioServerExecutionFactory.providerId,
      'storedAudioServerExecutionFactory',
      providerId,
      serviceId
    );
    if (service.capability.storedAudio.executionKind !== 'provider_native') {
      throw new Error(
        `STT stored audio server factory requires provider-native storage: ${providerId}:${serviceId}`
      );
    }
    if (!service.supportedSources.includes('server')) {
      throw new Error(
        `STT stored audio server factory requires server source: ${providerId}:${serviceId}`
      );
    }
    if (service.capability.storedAudio.serverBillingKind === null) {
      throw new Error(
        `STT stored audio server factory requires billing: ${providerId}:${serviceId}`
      );
    }
  }

  if (
    service.executionKind === 'unary' &&
    service.supportedSources.includes('server') &&
    !service.serverExecutionFactory
  ) {
    throw new Error(
      `STT server service requires server execution factory: ${providerId}:${serviceId}`
    );
  }
  if (
    service.executionKind === 'streaming' &&
    service.supportedSources.includes('server') &&
    service.serverBillingKind !== 'per_session_duration'
  ) {
    throw new Error(
      `STT streaming server service requires per_session_duration billing: ${providerId}:${serviceId}`
    );
  }
  if (
    service.executionKind === 'streaming' &&
    service.supportedSources.includes('server') &&
    !service.serverSessionFactory
  ) {
    throw new Error(
      `STT streaming server service requires session factory: ${providerId}:${serviceId}`
    );
  }
  if (service.sessionAdapter) {
    assertBindingProviderId(
      service.sessionAdapter.providerId,
      'sessionAdapter',
      providerId,
      serviceId
    );
  }
  if (service.storedAudioAdapter) {
    assertBindingProviderId(
      service.storedAudioAdapter.providerId,
      'storedAudioAdapter',
      providerId,
      serviceId
    );
    if (service.capability.storedAudio.executionKind !== 'provider_native') {
      throw new Error(
        `STT stored audio adapter shape mismatch: ${providerId}:${serviceId}`
      );
    }
  }
  if (
    service.capability.storedAudio.executionKind === 'provider_native' &&
    service.supportedSources.includes('server') &&
    service.capability.storedAudio.serverBillingKind !== null &&
    !service.storedAudioServerExecutionFactory
  ) {
    throw new Error(
      `STT server provider-native stored audio service requires execution factory: ${providerId}:${serviceId}`
    );
  }
};
