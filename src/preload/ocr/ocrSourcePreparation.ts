/** 中文：OCR 来源准备复用安全凭据与公共计费描述，不解析 Provider 协议。 */
import type {
  MeteredAuthorizeContext,
  MeteredControlPlane,
} from 'preload/controlPlane/metered/meteredOperationDescriptor';
import { createOcrMeteredOperationDescriptor } from 'preload/controlPlane/metered/meteredOperationDescriptor';
import type { AiAdapterAuthentication } from 'shared/ai/providerAuthentication';
import { freezeAiCapabilityRoute } from 'shared/ai/capabilityRoute';
import type { ByokRuntimeCredentialPayload } from 'shared/secrets/types';
import type {
  OcrProvider,
  OcrProviderResult,
  OcrRecognitionRequest,
} from 'shared/ocr/types';

/** 中文：组合根负责安全 IO，协议 Adapter 只接收准备后的认证材料。 */
export type OcrSourceDependencies = {
  /** 中文：按冻结身份读取精确凭据，不读取当前设置。 */
  resolveCredential?: (
    /** 中文：凭据归属的厂商。 */ providerId: string,
    /** 中文：安全存储档案。 */ profileId: string,
    /** 中文：用户选定的凭据。 */ credentialId: string,
    /** 中文：冻结的服务地址。 */ baseUrl: string
  ) => Promise<ByokRuntimeCredentialPayload | null>;
  /** 中文：只在 Server 创建控制面，共用预留、授权、报告与结算实现。 */
  createControlPlane?: (
    /** 中文：固定请求与实时读取的 Provider 回执。 */
    capture: {
      /** 中文：本次请求快照，供摘要绑定使用。 */ request: OcrRecognitionRequest & {
        requestKey: string;
      };
      /** 中文：读取协议层已完成的实际用量与请求 ID。 */ getReceipt: () =>
        | OcrProviderResult
        | undefined;
    }
  ) => MeteredControlPlane;
};
const failure = (reason: string): never => {
  throw { code: 'provider_not_configured', reason };
};

/** 中文：来源差异收敛在执行边界，不进入截图或面试业务流程。 */
export const prepareOcrSource = async (
  /** 中文：已经冻结并具有稳定请求身份的 OCR 请求。 */ request: OcrRecognitionRequest & {
    requestKey: string;
  },
  /** 中文：已注册的协议实现及预估规则。 */ provider: OcrProvider,
  /** 中文：组合根注入的凭据与控制面。 */ dependencies: OcrSourceDependencies,
  /** 中文：读取 Provider 原生回执，供计费收口使用。 */ getReceipt: () =>
    | OcrProviderResult
    | undefined
) => {
  let route = request.route;
  let authentication: AiAdapterAuthentication = { source: 'local' };
  if (route.source === 'byok') {
    if (!route.secretsProfileId?.trim() || !route.credentialId?.trim())
      failure('missing_frozen_byok_credential_reference');
    const credential = await dependencies.resolveCredential?.(
      route.providerId,
      route.secretsProfileId!,
      route.credentialId!,
      route.baseUrl ?? ''
    );
    if (
      !credential ||
      !Object.keys(credential.credentialFields).length ||
      Object.values(credential.credentialFields).some(
        value => typeof value !== 'string' || !value.trim()
      )
    )
      failure('missing_credentials');
    route = freezeAiCapabilityRoute({ ...route, baseUrl: credential!.baseUrl });
    authentication = {
      source: 'byok',
      credentialFields: credential!.credentialFields,
    };
  }
  const estimated =
    route.source === 'server'
      ? provider.estimateImageInputTokens?.(request.input, route)
      : undefined;
  if (
    route.source === 'server' &&
    (typeof estimated !== 'number' ||
      !Number.isFinite(estimated) ||
      estimated < 0)
  )
    failure('ocr_usage_estimator_required');
  const descriptor =
    route.source === 'server'
      ? createOcrMeteredOperationDescriptor({
          providerId: route.providerId,
          model: route.model ?? undefined,
          operation: 'recognize_screenshot',
          estimatedImageInputTokens: estimated!,
          requestDigest: 'pending',
          reserveExpiresInSeconds: 300,
        })
      : undefined;
  const controlPlane =
    route.source === 'server'
      ? dependencies.createControlPlane?.({ request, getReceipt })
      : undefined;
  return {
    route,
    descriptor,
    controlPlane,
    /** 中文：Server 必须已授权后才允许 Adapter 接触云端。 */
    authentication: (
      authorize?: MeteredAuthorizeContext
    ): AiAdapterAuthentication => {
      if (route.source !== 'server') return authentication;
      if (!authorize) return failure('ocr_server_authorization_required');
      return { source: 'server', providerAuth: authorize.providerAuth };
    },
  };
};
