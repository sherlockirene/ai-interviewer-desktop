/** 中文：OCR 生产组合根接线，复用现有安全凭据、鉴权和计费控制面。 */
import { createHash } from 'node:crypto';
import { resolveByokProviderRuntimeCredentialPayload } from 'preload/ai/request/aiByokRuntimeCredentials';
import { createEgressRequestDigest } from 'preload/ai/egress/aiEgressDigest';
import {
  AUTH_TIMEOUT_MS,
  resolveAuthApiBaseUrl,
} from 'preload/auth/authConfig';
import type { AuthSessionStore } from 'preload/auth/session/authSessionStore';
import type { ControlPlaneRequestExecutor } from 'preload/controlPlane/client/controlPlaneTypes';
import { createMeteredControlPlaneAdapter } from 'preload/controlPlane/metered/meteredControlPlaneAdapter';
import type { OcrSourceDependencies } from './ocrSourcePreparation';
/** 中文：根节点注入账户 IO；本地请求不会触发这些依赖。 */
export const createOcrRuntimeDependencies = (options: {
  /** 中文：应用实例的安全会话存储。 */ authStore?: AuthSessionStore;
  /** 中文：共用控制面网络客户端。 */ controlPlaneClient?: ControlPlaneRequestExecutor;
}): OcrSourceDependencies => ({
  resolveCredential: resolveByokProviderRuntimeCredentialPayload,
  createControlPlane: ({ request, getReceipt }) =>
    createMeteredControlPlaneAdapter({
      authStore: options.authStore,
      controlPlaneClient: options.controlPlaneClient,
      baseUrl: resolveAuthApiBaseUrl(),
      timeoutMs: AUTH_TIMEOUT_MS.profile,
      clientTraceId: request.requestKey,
      createRequestDigest: ({ usageIntentId }) =>
        createEgressRequestDigest({
          usageIntentId,
          providerType: 'OCR',
          providerId: request.route.providerId,
          operation: 'recognize_screenshot',
          model: request.route.model ?? '',
          apiUrl: request.route.baseUrl ?? '',
          // 中文：摘要绑定图像内容与形状，不将截图原文交给控制面或日志。
          question: JSON.stringify({
            hash: createHash('sha256')
              .update(request.input.image)
              .digest('hex'),
            format: request.input.format,
            width: request.input.width,
            height: request.input.height,
          }),
        }),
      getUsage: () => {
        const usage = getReceipt()?.usage;
        return usage
          ? {
              imageInputTokens: usage.inputTokens,
              outputQuantity: usage.outputTokens,
            }
          : undefined;
      },
      getOutcomeMetadata: () => ({
        providerRequestId: getReceipt()?.providerRequestId,
        providerRequestIdSource: getReceipt()?.providerRequestId
          ? 'provider_native'
          : 'missing',
        usageSource: getReceipt()?.usage ? 'provider_response' : 'zero',
      }),
      cancelPolicy: 'settle-fallback-only',
    }),
});
