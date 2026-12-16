// 仅在验收内存边界返回固定静音 WAV，不连接模型、网络或真实凭据。
import type { PreloadAPI } from 'preload/api';
import type { SpeechAudio } from 'shared/tts/types';

const createSilentWav = (): SpeechAudio => {
  const sampleRate = 24000;
  const dataSize = sampleRate * 2 * 10;
  const bytes = new ArrayBuffer(44 + dataSize);
  const view = new DataView(bytes);
  const write = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++)
      view.setUint8(offset + i, value.charCodeAt(i));
  };
  write(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  write(8, 'WAVE');
  write(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, 'data');
  view.setUint32(40, dataSize, true);
  return { bytes, mimeType: 'audio/wav', sampleRate };
};

/** 每次安装独立拥有待交付音频；取消和离页清理均使迟到任务失效。 */
export const createAcceptanceTtsBridge = (): PreloadAPI['tts'] => {
  const pending = new Map<string, () => void>();
  let disposed = false;
  const cancel = (requestKey: string) => {
    const stop = pending.get(requestKey);
    stop?.();
    return Boolean(stop);
  };
  return {
    getLocalStatus: async query => ({
      ready:
        !disposed &&
        (!query ||
          (query.providerId === 'local-kokoro' &&
            query.serviceId === 'kokoro-v1_1')),
      resourceVersion: 'v1.1-zh-fp32',
    }),
    synthesize: request =>
      new Promise((resolve, reject) => {
        if (disposed) {
          reject(new DOMException('Disposed', 'AbortError'));
          return;
        }
        cancel(request.requestKey);
        const timer = setTimeout(() => {
          pending.delete(request.requestKey);
          resolve(createSilentWav());
        }, 30);
        pending.set(request.requestKey, () => {
          clearTimeout(timer);
          pending.delete(request.requestKey);
          reject(new DOMException('Cancelled', 'AbortError'));
        });
      }),
    cancel,
    dispose: () => {
      disposed = true;
      for (const stop of [...pending.values()]) stop();
    },
  };
};
