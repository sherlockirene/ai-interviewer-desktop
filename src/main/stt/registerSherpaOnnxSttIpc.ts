import { ipcMain } from 'electron';

import type {
  SherpaOnnxSttAudioInput,
  SherpaOnnxSttService,
  SherpaOnnxSttStartInput,
} from './SherpaOnnxSttService';
import { STT_IPC_CHANNELS } from 'shared/stt/ipc';

/** 中文：本地模型 STT IPC 注册所需的主进程服务。 */
export type RegisterSherpaOnnxSttIpcOptions = Readonly<{
  /** 中文：按公共 sessionId 管理本地模型识别会话的服务。 */
  service: SherpaOnnxSttService;
}>;

/**
 * 中文：只负责把本地模型服务暴露给 Preload，不参与 Provider 选择和业务结果处理。
 */
export const registerSherpaOnnxSttIpc = ({
  service,
}: RegisterSherpaOnnxSttIpcOptions) => {
  ipcMain.handle(
    STT_IPC_CHANNELS.sherpaOnnxStart,
    async (_event, input: SherpaOnnxSttStartInput) => service.start(input)
  );

  ipcMain.handle(
    STT_IPC_CHANNELS.sherpaOnnxSendAudio,
    async (_event, input: SherpaOnnxSttAudioInput) => service.sendAudio(input)
  );

  ipcMain.handle(
    STT_IPC_CHANNELS.sherpaOnnxFinish,
    async (_event, sessionId: string) => service.finish(sessionId)
  );

  ipcMain.handle(
    STT_IPC_CHANNELS.sherpaOnnxClose,
    async (_event, sessionId: string) => service.close(sessionId)
  );

  return {
    /** 中文：应用退出时释放所有本地模型识别会话。 */
    shutdown: () => service.shutdown(),
  };
};
