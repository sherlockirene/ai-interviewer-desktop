import { ipcRenderer } from 'electron';
import { createEgressRequestDigest } from 'preload/ai/egress/aiEgressDigest';
import { resolveByokProviderRuntimeCredentialPayload } from 'preload/ai/request/aiByokRuntimeCredentials';
import { executeTtsSynthesis } from 'preload/ai/request/tts/ttsExecution';
import type { TtsProviderRegistry } from 'preload/ai/request/tts/ttsProviderRegistry';
/** 中文：TTS 桥接复用现有安全凭据、公共计费适配器和请求摘要。 */
import {
  AUTH_TIMEOUT_MS,
  resolveAuthApiBaseUrl,
} from 'preload/auth/authConfig';
import type { AuthSessionStore } from 'preload/auth/session/authSessionStore';
import type { ControlPlaneRequestExecutor } from 'preload/controlPlane/client/controlPlaneTypes';
import { createMeteredControlPlaneAdapter } from 'preload/controlPlane/metered/meteredControlPlaneAdapter';
import {
  type LocalTtsQuery,
  type LocalTtsStatus,
  TTS_IPC_CHANNELS,
} from 'shared/tts/ipc';
import type {
  SpeechAudio,
  TtsCancelOptions,
  TtsSynthesisRequest,
} from 'shared/tts/types';

/** 中文：按请求键拥有取消句柄，不将 AbortSignal 或凭据跨桥接传递。 */
export const createTtsRequestAPI = (
  execute: (
    request: TtsSynthesisRequest,
    signal: AbortSignal
  ) => Promise<SpeechAudio>,
  cancelQueued?: (requestKey: string) => Promise<boolean>
) => {
  const requests = new Map<
    string,
    { controller: AbortController; request: TtsSynthesisRequest }
  >();
  return {
    synthesize: async (request: TtsSynthesisRequest): Promise<SpeechAudio> => {
      if (!request.requestKey?.trim())
        throw {
          code: 'provider_not_configured',
          reason: 'tts_request_invalid',
        };
      requests.get(request.requestKey)?.controller.abort();
      const controller = new AbortController();
      requests.set(request.requestKey, { controller, request });
      try {
        return await execute(request, controller.signal);
      } finally {
        if (requests.get(request.requestKey)?.controller === controller)
          requests.delete(request.requestKey);
      }
    },
    cancel: (requestKey: string, options?: TtsCancelOptions): boolean => {
      const entry = requests.get(requestKey);
      if (!entry) return false;
      if (options?.queuedOnly) {
        // 此操作不能中断已开始的云端计费请求或 Local 推理。
        if (entry.request.route?.source !== 'local' || !cancelQueued)
          return false;
        void cancelQueued(requestKey)
          .then(cancelled => {
            if (cancelled) entry.controller.abort();
          })
          .catch(() => undefined);
      } else entry.controller.abort();
      return true;
    },
    dispose: (): void => {
      for (const { controller } of requests.values()) controller.abort();
      requests.clear();
    },
  };
};

/** 中文：根装配注入 Registry 与认证依赖，三来源共用 executeTtsSynthesis。 */
const createTtsExecutionAPI = (options: {
  registry: TtsProviderRegistry;
  authStore: AuthSessionStore;
  controlPlaneClient: ControlPlaneRequestExecutor;
}) =>
  createTtsRequestAPI(
    async (request, signal) => {
      const result = await executeTtsSynthesis(
        request,
        {
          registry: options.registry,
          resolveCredential: resolveByokProviderRuntimeCredentialPayload,
          createControlPlane: capture =>
            createMeteredControlPlaneAdapter({
              baseUrl: resolveAuthApiBaseUrl(),
              timeoutMs: AUTH_TIMEOUT_MS.profile,
              authStore: options.authStore,
              controlPlaneClient: options.controlPlaneClient,
              clientTraceId: request.requestKey,
              createRequestDigest: ({ usageIntentId }) =>
                createEgressRequestDigest({
                  usageIntentId,
                  providerType: 'TTS',
                  providerId: request.route.providerId,
                  operation: 'synthesize_speech',
                  model: request.route.model,
                  apiUrl: request.route.baseUrl,
                  question: JSON.stringify({
                    text: request.intent.text,
                    language: request.intent.language,
                    voiceId: request.route.voiceId,
                  }),
                }),
              getUsage: () =>
                capture.getUsage() ?? {
                  unit: 'char',
                  quantity: Array.from(request.intent.text).length,
                },
              getOutcomeMetadata: () => ({
                providerRequestId: capture.getProviderRequestId(),
                providerRequestIdSource: capture.getProviderRequestId()
                  ? 'provider_native'
                  : 'missing',
                usageSource: capture.getUsageSource(),
              }),
              cancelPolicy: 'settle-fallback-only',
            }),
        },
        signal
      );
      return result.value;
    },
    requestKey =>
      ipcRenderer.invoke(TTS_IPC_CHANNELS.cancel, requestKey, {
        queuedOnly: true,
      })
  );

/** 中文：Local 可用性不依赖账户；三来源仍复用同一个合成桥接入口。 */
export const createTtsAPI = (
  options: Parameters<typeof createTtsExecutionAPI>[0]
) => ({
  ...createTtsExecutionAPI(options),
  getLocalStatus: async (query?: LocalTtsQuery): Promise<LocalTtsStatus> => {
    if (!query) return { ready: false, reason: 'tts_service_required' };
    try {
      const adapter = options.registry.resolve(query);
      return (
        (await adapter.getLocalStatus?.()) ?? {
          ready: false,
          reason: 'tts_local_probe_unavailable',
        }
      );
    } catch {
      return { ready: false, reason: 'tts_local_probe_failed' };
    }
  },
});
