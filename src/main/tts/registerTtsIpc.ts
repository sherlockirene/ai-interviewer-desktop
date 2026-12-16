/** 中文：按 Renderer 拥有本地请求；只桥接意图，不接受模型文件路径。 */
import { ipcMain } from 'electron';
import type { WebContents } from 'electron';
import {
  type LocalTtsInput,
  type LocalTtsStatus,
  type LocalTtsWorkerResponse,
  TTS_IPC_CHANNELS,
} from 'shared/tts/ipc';
import type { TtsCancelOptions } from 'shared/tts/types';
import type { LocalTtsUtilityService } from './ttsUtilityProcess';

/** 中文：桥接请求按窗口隔离，窗口关闭和应用退出时释放独立推理进程。 */
export const registerTtsIpc = (options: {
  service: LocalTtsUtilityService;
  getStatus: () => LocalTtsStatus;
}) => {
  const active = new Map<number, Set<string>>();
  const watched = new Set<number>();
  const track = (sender: WebContents, key: string) => {
    if (!watched.has(sender.id)) {
      watched.add(sender.id);
      sender.once('destroyed', () => {
        for (const request of active.get(sender.id) ?? [])
          options.service.cancel(request);
        active.delete(sender.id);
        watched.delete(sender.id);
      });
    }
    const requests = active.get(sender.id) ?? new Set<string>();
    requests.add(key);
    active.set(sender.id, requests);
  };
  ipcMain.handle(TTS_IPC_CHANNELS.status, () => options.getStatus());
  ipcMain.handle(
    TTS_IPC_CHANNELS.synthesize,
    async (event, input: LocalTtsInput): Promise<LocalTtsWorkerResponse> => {
      const requestKey = `${event.sender.id}:${input.requestKey}`;
      try {
        track(event.sender, requestKey);
        const audio = await options.service.synthesize({
          requestKey,
          intent: input.intent,
          voiceId: input.voiceId,
          ...(input.priority ? { priority: input.priority } : {}),
        });
        return { requestKey: input.requestKey, ok: true, audio };
      } catch (error) {
        const message = error instanceof Error ? error.message : '';
        return {
          requestKey: input.requestKey,
          ok: false,
          reason: /^tts_[a-z0-9_]+$/.test(message)
            ? message
            : 'tts_local_failed',
        };
      } finally {
        active.get(event.sender.id)?.delete(requestKey);
      }
    }
  );
  ipcMain.handle(
    TTS_IPC_CHANNELS.cancel,
    (event, key: string, cancelOptions?: TtsCancelOptions) =>
      cancelOptions?.queuedOnly
        ? options.service.cancel(`${event.sender.id}:${key}`, {
            queuedOnly: true,
          })
        : options.service.cancel(`${event.sender.id}:${key}`)
  );
  return {
    shutdown: () => {
      options.service.dispose();
      active.clear();
      for (const channel of Object.values(TTS_IPC_CHANNELS))
        ipcMain.removeHandler(channel);
    },
  };
};
