/** 中文：音色试听 IO；Local 使用本地合成，云端只读取官方公开样音。 */
import type { TtsFacade } from '../domain/TtsFacade';

/** 中文：仅组合 IO，不保存设置或调用平台计费。 */
export const createVoicePreviewFacade = (input: {
  /** 中文：现有本地合成端口。 */
  local: TtsFacade;
  /** 中文：读取点击时已冻结的官方样音地址。 */
  resolveSampleUrl: () => string | undefined;
  /** 中文：可注入的公开资源请求，不携带认证信息。 */
  fetcher?: typeof fetch;
}): TtsFacade => {
  const requests = new Map<string, AbortController>();
  return {
    getLocalStatus: query => input.local.getLocalStatus(query),
    cancel: (key, options) => {
      const controller = requests.get(key);
      if (controller) controller.abort();
      else input.local.cancel(key, options);
    },
    synthesize: async request => {
      if (request.route.source === 'local')
        return input.local.synthesize(request);
      const address = input.resolveSampleUrl();
      if (!address)
        throw {
          code: 'provider_not_configured',
          reason: 'tts_preview_unavailable',
        };
      const url = new URL(address);
      if (url.protocol !== 'https:' || url.username || url.password)
        throw {
          code: 'provider_not_configured',
          reason: 'tts_preview_url_invalid',
        };
      const controller = new AbortController();
      requests.get(request.requestKey)?.abort();
      requests.set(request.requestKey, controller);
      const timer = setTimeout(() => controller.abort(), 30_000);
      const max = 10 * 1024 * 1024;
      try {
        const response = await (input.fetcher ?? fetch)(url.toString(), {
          signal: controller.signal,
          credentials: 'omit',
          redirect: 'error',
        });
        if (
          !response.ok ||
          !response.body ||
          Number(response.headers.get('content-length')) > max
        )
          throw new Error('tts_preview_download_failed');
        const reader = response.body.getReader();
        const chunks: Uint8Array[] = [];
        let length = 0;
        try {
          while (true) {
            const chunk = await reader.read();
            if (chunk.done) break;
            length += chunk.value.byteLength;
            if (length > max) {
              await reader.cancel();
              throw new Error('tts_preview_too_large');
            }
            chunks.push(chunk.value);
          }
        } finally {
          reader.releaseLock();
        }
        const bytes = new Uint8Array(length);
        let offset = 0;
        for (const chunk of chunks) {
          bytes.set(chunk, offset);
          offset += chunk.byteLength;
        }
        if (
          length < 44 ||
          String.fromCharCode(...bytes.slice(0, 4)) !== 'RIFF' ||
          String.fromCharCode(...bytes.slice(8, 12)) !== 'WAVE'
        )
          throw new Error('tts_preview_audio_invalid');
        return { bytes: bytes.buffer, mimeType: 'audio/wav' };
      } finally {
        clearTimeout(timer);
        if (requests.get(request.requestKey) === controller)
          requests.delete(request.requestKey);
      }
    },
  };
};
