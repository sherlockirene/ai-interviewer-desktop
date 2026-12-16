import type { SherpaOnnxSttService } from './SherpaOnnxSttService';
// Utility 进程按顺序执行模型服务，重计算只发生在这个进程。
import { createPackagedSherpaOnnxSttService } from './createSherpaOnnxSttService';
import { localSttErrorCode } from './sherpaOnnxUtilityProtocol';
import type {
  SherpaUtilityRequest,
  SherpaUtilityResponse,
} from './sherpaOnnxUtilityProtocol';

interface WorkerPort {
  on(
    event: 'message',
    callback: (event: { data: SherpaUtilityRequest }) => void
  ): unknown;
  postMessage(response: SherpaUtilityResponse): void;
}

/** 复用既有模型服务；主进程不导入此模块，不读取模型文件。 */
export const attachSherpaOnnxUtilityHost = (
  port: WorkerPort,
  createService = createPackagedSherpaOnnxSttService
) => {
  let service: SherpaOnnxSttService | undefined;
  let queue = Promise.resolve();
  port.on('message', ({ data }) => {
    queue = queue.then(async () => {
      try {
        let events: readonly import(
          'shared/stt/sherpaOnnxRuntime'
        ).SherpaOnnxRuntimeEvent[] = [];
        if (data.command === 'start') {
          if (service) throw new Error('already_started');
          service = createService({
            resourcesRoot: data.resourcesRoot,
            ...(data.runtimeRoot ? { runtimeRoot: data.runtimeRoot } : {}),
          });
          await service.start(data.input);
        } else if (!service) {
          throw new Error('not_started');
        } else if (data.command === 'sendAudio') {
          events = await service.sendAudio(data.input);
        } else if (data.command === 'finish') {
          events = await service.finish(data.sessionId);
        } else {
          throw new Error('unknown_command');
        }
        port.postMessage({ requestId: data.requestId, ok: true, events });
      } catch (error) {
        port.postMessage({
          requestId: data.requestId,
          ok: false,
          error: localSttErrorCode(error),
        });
      }
    });
  });
};
