import {
  STT_PROVIDER_CAPABILITIES,
  getSttCredentialRestoreFields,
  type SttCredentialStorage,
} from 'shared/stt/providerCapabilities';
import type { SttProviderId } from 'shared/stt/types';

/** 中文：设置表单按 Provider 收集的不透明凭据值，不由公共验证器解释。 */
export type SttCredentialsByProvider = Readonly<
  Record<string, Readonly<Record<string, unknown>>>
>;

/** 中文：一个 STT Provider 的通用凭据生命周期适配契约。 */
export type SttCredentialAdapter = {
  /** 中文：该适配器对应的 Provider 标识。 */
  providerId: string;
  /** 中文：从设置表单快照中提取非空凭据字段。 */
  resolveCredentials: (
    /** 中文：所有 Provider 的表单凭据；适配器只读取自己的键。 */
    credentialsByProvider: SttCredentialsByProvider
  ) => Readonly<Record<string, unknown>> | null;
  /** 中文：验证成功后由哪一类凭据存储责任方处理。 */
  storage: SttCredentialStorage;
  /** 中文：运行时恢复时从安全存储读取的共同必需字段。 */
  restoreFields: readonly string[];
  /** 中文：把不透明值转换为安全存储接口需要的字符串字段。 */
  toSecretPayload: (
    /** 中文：已经过字段声明过滤的 Provider 凭据。 */
    credentials: Readonly<Record<string, unknown>>
  ) => Record<string, string>;
};

const toNonEmptyCredentialEntries = (
  /** 中文：待过滤的 Provider 凭据字段。 */
  credentials: Readonly<Record<string, unknown>> | undefined,
  /** 中文：能力声明允许读取的凭据字段。 */
  declaredFields: ReadonlySet<string>
): Record<string, unknown> => {
  if (!credentials) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(credentials).filter(([field, value]) => {
      if (!declaredFields.has(field)) {
        return false;
      }
      return typeof value === 'string' ? value.trim().length > 0 : value != null;
    })
  );
};

/**
 * 中文：按 STT Service 能力声明构建凭据适配器。
 *
 * 新增 Provider 只需补充能力声明和自己的 Adapter 协议校验；公共设置
 * 验证器不再增加 providerId 分支。
 */
export const createSttCredentialAdapterRegistry = (): Readonly<
  Record<string, SttCredentialAdapter>
> => {
  const registry: Record<string, SttCredentialAdapter> = {};
  for (const [providerId, capability] of Object.entries(
    // 中文：声明目录是凭据字段和存储责任的唯一元数据来源。
    STT_PROVIDER_CAPABILITIES
  )) {
    const byokServices = capability.services.filter(service =>
      service.supportedSources.includes('byok')
    );
    if (!byokServices.length) {
      continue;
    }
    const declaredFields = new Set(
      byokServices.flatMap(service => [
        ...(service.credentialSchema?.requiredFields ?? []),
        ...(service.credentialSchema?.optionalFields ?? []),
      ])
    );
    const storage = byokServices.some(
      service => service.credentialStorage === 'secure'
    )
      ? 'secure'
      : byokServices.some(service => service.credentialStorage === 'external')
        ? 'external'
        : 'none';
    registry[providerId] = {
      providerId,
      resolveCredentials: credentialsByProvider => {
        const credentials = toNonEmptyCredentialEntries(
          credentialsByProvider[providerId],
          declaredFields
        );
        return Object.keys(credentials).length > 0 ? credentials : null;
      },
      storage,
      restoreFields: getSttCredentialRestoreFields(providerId),
      toSecretPayload: credentials =>
        Object.fromEntries(
          Object.entries(credentials).flatMap(([field, value]) =>
            typeof value === 'string' && value.trim()
              ? [[field, value.trim()]]
              : []
          )
        ),
    };
  }
  return Object.freeze(registry);
};

/** 中文：按 Provider 取得设置层当前使用的凭据适配器。 */
export const resolveSttCredentialAdapter = (
  /** 中文：待验证或恢复的 STT Provider。 */
  providerId: SttProviderId | string,
  /** 中文：可注入的适配器目录；缺省使用当前内置能力目录。 */
  registry: Readonly<Record<string, SttCredentialAdapter>> =
    createSttCredentialAdapterRegistry()
): SttCredentialAdapter | null => registry[providerId.trim().toLowerCase()] ?? null;
