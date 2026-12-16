// 主进程与专属模型进程之间的内部协议；不记录 PCM 或识别文字。
import type { SherpaOnnxRuntimeEvent } from 'shared/stt/sherpaOnnxRuntime';
import type {
  SherpaOnnxSttAudioInput,
  SherpaOnnxSttStartInput,
} from './SherpaOnnxSttService';

export type SherpaUtilityCommand =
  | {
      command: 'start';
      resourcesRoot: string /** 中文：签名包内运行库根目录。 */;
      runtimeRoot?: string;
      input: SherpaOnnxSttStartInput;
    }
  | { command: 'sendAudio'; input: SherpaOnnxSttAudioInput }
  | { command: 'finish'; sessionId: string };
export type SherpaUtilityRequest = SherpaUtilityCommand & { requestId: number };
export type SherpaUtilityResponse =
  | { requestId: number; ok: true; events: readonly SherpaOnnxRuntimeEvent[] }
  | { requestId: number; ok: false; error: string };

/** 保留资源诊断码，不把第三方异常中的输入/路径带回页面。 */
export const localSttErrorCode = (error: unknown): string => {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' && /^local_stt_[a-z_]+$/.test(code)
    ? code
    : 'local_stt_worker_failed';
};
