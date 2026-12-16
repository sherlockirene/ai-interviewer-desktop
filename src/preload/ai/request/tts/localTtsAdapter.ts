/** 中文：Local 只翻译通用意图为本地 IPC，平台鉴权和扣费不进入本 Adapter。 */
import { ipcRenderer } from 'electron';
import {
  type LocalTtsInput,
  type LocalTtsWorkerResponse,
  TTS_IPC_CHANNELS,
} from 'shared/tts/ipc';
import {
  LOCAL_TTS_MODEL_VERSION,
  LOCAL_TTS_PROVIDER_ID,
  LOCAL_TTS_SERVICE_ID,
} from 'shared/tts/localTtsResources';
import type { TtsProviderAdapter } from './ttsProviderAdapter';
type LocalTtsPort = {
  synthesize: (
    input: LocalTtsInput
  ) => Promise<
    | LocalTtsWorkerResponse
    | { ok: true; audio: import('shared/tts/types').SpeechAudio }
  >;
  cancel: (key: string) => Promise<unknown>;
};
const failure = (reason: string) =>
  Object.assign(new Error(reason), { code: 'provider_not_configured', reason });

/** 中文：由唯一 ProviderPackage 装配，测试通过注入 IPC 替身断言真实边界。 */
export const createLocalTtsAdapter = (
  port: LocalTtsPort = {
    synthesize: input => ipcRenderer.invoke(TTS_IPC_CHANNELS.synthesize, input),
    cancel: key => ipcRenderer.invoke(TTS_IPC_CHANNELS.cancel, key),
  }
): TtsProviderAdapter => ({
  providerId: LOCAL_TTS_PROVIDER_ID,
  serviceId: LOCAL_TTS_SERVICE_ID,
  timeoutMs: 120000,
  getLocalStatus: async () => ({
    ...(await ipcRenderer.invoke(TTS_IPC_CHANNELS.status)),
    resourceVersion: LOCAL_TTS_MODEL_VERSION,
  }),
  validate: (intent, route) => {
    if (
      route.source !== 'local' ||
      route.model !== LOCAL_TTS_SERVICE_ID ||
      route.serviceId !== LOCAL_TTS_SERVICE_ID
    )
      throw failure('tts_service_not_supported');
    if (!intent.text?.trim()) throw failure('tts_text_required');
    if (Array.from(intent.text).length > 600)
      throw failure('tts_text_too_long');
    if (!/^\d{1,3}$/.test(route.voiceId) || Number(route.voiceId) >= 103)
      throw failure('tts_voice_not_supported');
  },
  synthesize: async (intent, context) => {
    if (context.signal?.aborted) throw failure('tts_cancelled');
    const cancel = () => {
      void port.cancel(context.requestKey).catch(() => undefined);
    };
    context.signal?.addEventListener('abort', cancel, { once: true });
    try {
      const result = await port.synthesize({
        requestKey: context.requestKey,
        intent,
        voiceId: context.route.voiceId,
        ...(context.priority ? { priority: context.priority } : {}),
      });
      if (!result.ok) throw failure(result.reason);
      return { value: result.audio };
    } finally {
      context.signal?.removeEventListener('abort', cancel);
    }
  },
});
