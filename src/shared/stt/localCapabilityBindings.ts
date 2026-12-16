import {
  type CapabilityBinding,
  createCapabilityBindingId,
  isCapabilityBindingUsable,
} from 'shared/capabilities/capabilitySelection';

import {
  STT_PROVIDER_CAPABILITIES,
  getSttServiceRuntimeBindingKey,
} from './providerCapabilities';

/** 中文：本地 STT Binding 初始化所需的运行时输入。 */
export type LocalSttCapabilityBindingsInput = {
  /** 中文：设置层当前允许展示的 STT Provider 标识。 */
  providerIds: readonly string[];
  /** 中文：Preload Registry 实际注册的 Provider:Service 复合键。 */
  runtimeServiceKeys: readonly string[];
  /** 中文：设置单例中已经保存的完整 Binding，用于幂等初始化。 */
  existingBindings: Readonly<Record<string, CapabilityBinding>>;
};

const normalizeRuntimeServiceKey = (value: string): string =>
  value.trim().toLowerCase();

/**
 * 中文：为声明支持 local 来源且已被当前运行时注册的 STT Service 生成
 * 可直接引用的正式 Binding。
 *
 * Provider 是否能执行由能力声明和运行时 Registry 共同决定；这里不按
 * Provider 名称写特判，也不把“出现在 Provider 列表”误当成“已经可执行”。
 *
 * @param input 中文：本地 Provider 列表、运行时 Service 目录和已有 Binding。
 * @returns 中文：只返回需要写入设置单例的新 Binding；调用方可以安全重复调用。
 */
export const createLocalSttCapabilityBindingsToUpsert = (
  input: LocalSttCapabilityBindingsInput
): CapabilityBinding[] => {
  const runtimeServiceKeys = new Set(
    input.runtimeServiceKeys.map(normalizeRuntimeServiceKey)
  );
  const result: CapabilityBinding[] = [];
  const visitedBindingIds = new Set<string>();

  for (const rawProviderId of input.providerIds) {
    const providerId = rawProviderId.trim().toLowerCase();
    const capability = STT_PROVIDER_CAPABILITIES[providerId];
    if (!capability) {
      continue;
    }

    for (const service of capability.services) {
      if (!service.supportedSources.includes('local')) {
        continue;
      }

      const runtimeServiceKey = normalizeRuntimeServiceKey(
        getSttServiceRuntimeBindingKey(providerId, service)
      );
      if (!runtimeServiceKeys.has(runtimeServiceKey)) {
        continue;
      }

      const bindingId = createCapabilityBindingId({
        domain: 'stt',
        providerId,
        serviceId: service.serviceId,
        source: 'local',
      });
      if (visitedBindingIds.has(bindingId)) {
        continue;
      }
      visitedBindingIds.add(bindingId);

      if (isCapabilityBindingUsable(input.existingBindings[bindingId])) {
        continue;
      }

      result.push({
        /** 中文：Provider、Service 和 local 来源组成稳定 Binding 身份。 */
        bindingId,
        /** 中文：该 Binding 属于 STT 能力域。 */
        domain: 'stt',
        /** 中文：来源于能力声明中的 Provider 标识。 */
        providerId,
        /** 中文：来源于能力声明中的具体 Service 标识。 */
        serviceId: service.serviceId,
        /** 中文：随应用运行的本地能力不需要凭据或 Server 计费。 */
        source: 'local',
        /** 中文：Registry 已确认可执行，因此本地 Binding 可直接使用。 */
        validation: 'valid',
      });
    }
  }

  return result;
};
