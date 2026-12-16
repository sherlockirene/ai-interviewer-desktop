import type { SttStartResult } from 'shared/stt/startResult';
import { isAbortError, isTimeoutError } from '../errors/errorMapper';
import {
  type CreateSttAPIOptions,
  createSttListeningCoordinator,
} from './sttListeningCoordinator';

export type { CreateSttAPIOptions } from './sttListeningCoordinator';

/**
 * STT 对外 Facade。
 *
 * 中文：Facade 只负责暴露稳定的 Preload 合同；实时监听和保存音频转写
 * 分别由对应协调器编排，Provider、权限、计费仍由公共执行层负责。
 */
export const createSttAPI = (options: CreateSttAPIOptions) => {
  const coordinator = createSttListeningCoordinator(options);
  return {
    ...coordinator,
    /** 在进入 contextBridge 前将取消转换为值，真实启动故障仍保持失败。 */
    startListeningWithRoute: async (
      input: Parameters<typeof coordinator.startListeningWithRoute>[0]
    ): Promise<SttStartResult> => {
      try {
        await coordinator.startListeningWithRoute(input);
      } catch (error) {
        if (isAbortError(error) && !isTimeoutError(error)) {
          return { status: 'cancelled' };
        }
        throw error;
      }
    },
  };
};
