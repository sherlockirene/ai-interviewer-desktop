import { ipcRenderer } from 'electron';

import { STT_IPC_CHANNELS } from 'shared/stt/ipc';
import type {
  SherpaOnnxRuntimePort,
  SherpaOnnxRuntimeSession,
} from 'shared/stt/sherpaOnnxRuntime';

/**
 * 中文：把公共本地模型会话端口接到主进程。
 *
 * Preload 不解析模型清单、不读取模型文件，只发送冻结会话配置和统一 PCM；
 * 主进程负责资源校验、模型加载以及会话释放。
 */
export const createSherpaOnnxIpcRuntime = (): SherpaOnnxRuntimePort => ({
  open: async input => {
    await ipcRenderer.invoke(STT_IPC_CHANNELS.sherpaOnnxStart, {
      /** 中文：跨进程隔离本地模型会话的公共身份。 */
      sessionId: input.sessionId,
      /** 中文：公共音频采集链冻结的采样率。 */
      sampleRate: input.sampleRate,
      ...(input.language ? { language: input.language } : {}),
    });

    let closed = false;
    const session: SherpaOnnxRuntimeSession = {
      pushPcm: async (sampleRate, samples) => {
        if (closed) {
          return [];
        }
        return ipcRenderer.invoke(STT_IPC_CHANNELS.sherpaOnnxSendAudio, {
          /** 中文：音频片段归属启动时冻结的会话。 */
          sessionId: input.sessionId,
          /** 中文：当前片段的 PCM 采样率。 */
          sampleRate,
          /** 中文：公共采集链转换后的 Float32 PCM。 */
          samples,
        });
      },
      finish: async () => {
        if (closed) {
          return [];
        }
        return ipcRenderer.invoke(
          STT_IPC_CHANNELS.sherpaOnnxFinish,
          input.sessionId
        );
      },
      close: async () => {
        if (closed) {
          return;
        }
        closed = true;
        await ipcRenderer.invoke(
          STT_IPC_CHANNELS.sherpaOnnxClose,
          input.sessionId
        );
      },
    };
    return session;
  },
});
