/** 中文：worker 消息宿主只负责本地合成和脱敏响应，不装配业务或计费服务。 */
import type {
  LocalTtsWorkerRequest,
  LocalTtsWorkerResponse,
} from 'shared/tts/ipc';
import { createPackagedKokoroTtsRuntime } from './createPackagedKokoroTtsRuntime';
import { validateKokoroSpeech } from './kokoroTtsRuntime';
interface WorkerPort {
  on(
    event: 'message',
    callback: (event: { data: LocalTtsWorkerRequest }) => void
  ): unknown;
  postMessage(response: LocalTtsWorkerResponse): void;
}

/** 中文：单次推理由主进程拥有生命周期；模型初始化失败只返回稳定原因。 */
export const attachLocalTtsUtilityHost = (
  port: WorkerPort,
  createRuntime = createPackagedKokoroTtsRuntime
): void => {
  port.on('message', ({ data }) => {
    try {
      validateKokoroSpeech(data.intent, data.voiceId);
      const runtime = data.runtimeRoot
        ? createRuntime(data.resourcesRoot, data.runtimeRoot)
        : createRuntime(data.resourcesRoot);
      const audio = runtime.synthesize(data.intent, data.voiceId);
      port.postMessage({ requestKey: data.requestKey, ok: true, audio });
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      port.postMessage({
        requestKey: data.requestKey,
        ok: false,
        reason: /^tts_[a-z0-9_]+$/.test(message) ? message : 'tts_local_failed',
      });
    }
  });
};
