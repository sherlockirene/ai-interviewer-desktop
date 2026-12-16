// STT provider validation helpers used by settings screen hooks.
import type { AppErrorCode } from 'shared/appError';
import {
  getSttProviderCapability,
  type SttServiceCapability,
} from 'shared/stt/providerCapabilities';
import type { SttProviderId } from 'shared/stt/types';
import type {
  SttCredentialValidationRequest,
  SttCredentialValidationResult,
} from 'shared/stt/types';
import {
  createSttCredentialAdapterRegistry,
  resolveSttCredentialAdapter,
  type SttCredentialAdapter,
  type SttCredentialsByProvider,
} from './sttCredentialAdapters';

export type SttValidationDetailedResult = {
  ok: boolean;
  errorCode?: AppErrorCode;
  errorReason?: string;
};

/** 中文：按 Service 保存的独立凭证校验结果；同一档案的服务状态互不覆盖。 */
export type SttServiceValidationResults = Record<
  string,
  SttValidationDetailedResult
>;

const mapCredentialValidationResult = (
  /** 中文：公共 STT Adapter 返回的通用凭证校验结果。 */
  result: SttCredentialValidationResult
): SttValidationDetailedResult => {
  if (result.ok) {
    return { ok: true };
  }
  return {
    ok: false,
    errorCode: result.error?.code ?? 'retryable',
    errorReason: result.error?.reason,
  };
};

const hasRequiredCredentialFields = (
  /** 中文：能力声明要求的字段集合。 */
  service: SttServiceCapability,
  /** 中文：当前 Provider 表单解析后的凭据字段。 */
  credentials: Readonly<Record<string, unknown>>
): boolean =>
  (service.credentialSchema?.requiredFields ?? []).every(field => {
    const value = credentials[field];
    return typeof value === 'string' ? value.trim().length > 0 : value != null;
  });

/** 中文：设置页按 Service 验证 STT 凭据的输入契约。 */
export type CreateSttValidatorOptions = {
  /** 中文：所有 STT Provider 的不透明凭据表单快照。 */
  credentialsByProvider?: SttCredentialsByProvider;
  /** 中文：可注入的 Provider 凭据适配器目录，测试和扩展使用。 */
  credentialAdapters?: Readonly<Record<string, SttCredentialAdapter>>;
  /** 中文：设置页调用的通用 Provider + Service 凭证校验端口。 */
  validateCredentials?: (
    input: SttCredentialValidationRequest
  ) => Promise<SttCredentialValidationResult>;
};

/**
 * 中文：创建 Provider 无关的 STT 凭据验证器。
 *
 * 公共层只遍历能力声明中的 Service，凭据字段由 Adapter 目录解析，
 * 协议有效性由对应 Preload Adapter 验证，不再按厂商写分支。
 */
export const createSttValidator = (options: CreateSttValidatorOptions) => {
  const credentialsByProvider = options.credentialsByProvider ?? {};
  const credentialAdapters =
    options.credentialAdapters ?? createSttCredentialAdapterRegistry();

  const validateServiceCredentials = async (input: {
    /** 中文：需要校验的 STT Provider。 */
    providerId: SttProviderId;
    /** 中文：当前 Provider 下独立验证的具体 Service。 */
    service: SttServiceCapability;
    /** 中文：由 Provider 凭据适配器解析出的不透明凭据字段。 */
    credentials: Readonly<Record<string, unknown>>;
  }): Promise<SttValidationDetailedResult | null> => {
    if (!options.validateCredentials) {
      return input.service.credentialValidationStrategy === 'local'
        ? { ok: true }
        : null;
    }
    return mapCredentialValidationResult(
      await options.validateCredentials({
        /** 中文：设置页当前选中的 STT Provider。 */
        providerId: input.providerId,
        /** 中文：当前 Provider 下正在独立校验的 Service。 */
        serviceId: input.service.serviceId,
        /** 中文：设置页校验的都是用户自有 BYOK 凭证。 */
        source: 'byok',
        /** 中文：字段含义由对应 Adapter 解释，设置公共层不解析。 */
        credentials: input.credentials,
      })
    );
  };

  /** 中文：按声明顺序串行校验一个 Provider 的所有 BYOK Service。 */
  const validateServices = async (
    /** 中文：需要独立发现能力的 STT Provider。 */
    providerId: SttProviderId,
    /** 中文：本次新增或编辑表单的显式凭据草稿；存在时不得读全局旧凭据。 */
    credentialsOverride?: Readonly<Record<string, unknown>>
  ): Promise<SttServiceValidationResults> => {
    const capability = (() => {
      try {
        return getSttProviderCapability(providerId);
      } catch {
        return null;
      }
    })();
    if (!capability) {
      return {};
    }
    const services = capability.services.filter(service =>
      service.supportedSources.includes('byok')
    );
    const adapter = resolveSttCredentialAdapter(providerId, credentialAdapters);
    const credentials = adapter?.resolveCredentials(
      credentialsOverride
        ? { ...credentialsByProvider, [providerId]: credentialsOverride }
        : credentialsByProvider
    );
    const results: SttServiceValidationResults = {};
    for (const service of services) {
      if (!credentials || !hasRequiredCredentialFields(service, credentials)) {
        results[service.serviceId] = {
          ok: false,
          errorCode: 'provider_not_configured',
        };
        continue;
      }
      const validated = await validateServiceCredentials({
        providerId,
        service,
        credentials,
      });
      results[service.serviceId] = validated ?? {
        ok: false,
        errorCode: 'provider_not_configured',
      };
    }
    return results;
  };

  return {
    validateServices,
    validateProvider: async (
      /** 中文：需要返回聚合结果的 STT Provider。 */
      providerId: SttProviderId
    ): Promise<SttValidationDetailedResult> => {
      const results = await validateServices(providerId);
      return (
        Object.values(results).find(result => result.ok) ?? {
          ok: false,
          errorCode: 'provider_not_configured',
        }
      );
    },
  };
};
