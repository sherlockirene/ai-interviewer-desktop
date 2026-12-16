/** 中文：每次本地合成拥有独立 worker；取消只终止本次推理，不占用 STT 进程。 */
import { join } from 'node:path';
import { app, utilityProcess } from 'electron';
import type {
  LocalTtsInput,
  LocalTtsWorkerRequest,
  LocalTtsWorkerResponse,
} from 'shared/tts/ipc';
import type { SpeechAudio, TtsCancelOptions } from 'shared/tts/types';
import { validateKokoroSpeech } from './kokoroTtsRuntime';

interface TtsWorker {
  on(event: 'spawn', listener: () => void): unknown;
  on(event: 'exit', listener: (code: number) => void): unknown;
  on(event: 'error', listener: (...args: unknown[]) => void): unknown;
  on(
    event: 'message',
    listener: (response: LocalTtsWorkerResponse) => void
  ): unknown;
  postMessage(request: LocalTtsWorkerRequest): void;
  kill(): boolean;
}

interface TtsJob {
  input: LocalTtsInput;
  resolve: (audio: SpeechAudio) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
  deadline: number;
  child?: TtsWorker;
}

/** 中文：共享有界队列拥有唯一 Local 资源；优先交互，取消可覆盖未启动任务。 */
export const createLocalTtsUtilityService = (options: {
  resourcesRoot: string;
  /** 中文：平台运行库的签名包路径，不由Renderer控制。 */
  runtimeRoot?: string;
  fork?: () => TtsWorker;
  timeoutMs?: number;
}) => {
  const requests = new Map<string, TtsJob>();
  const queue: TtsJob[] = [];
  let active: TtsJob | undefined;
  let disposed = false;

  const finish = (job: TtsJob, reason?: string, audio?: SpeechAudio) => {
    if (requests.get(job.input.requestKey) !== job) return;
    requests.delete(job.input.requestKey);
    clearTimeout(job.timer);
    const index = queue.indexOf(job);
    if (index >= 0) queue.splice(index, 1);
    if (active === job) active = undefined;
    // 先移除任务，再关闭 worker，防止同步 exit 回调重复收口。
    try {
      job.child?.kill();
    } catch {
      /* 退出中的 worker 仍按本次终态释放。 */
    }
    if (reason) job.reject(new Error(reason));
    else if (audio) job.resolve(audio);
    else job.reject(new Error('tts_audio_invalid'));
    drain();
  };
  const drain = () => {
    if (disposed || active) return;
    // 等待时间也计入总时限，过期排队任务不能再启动 worker。
    for (const job of [...queue]) {
      if (job.deadline <= Date.now()) finish(job, 'tts_local_timeout');
    }
    if (active || !queue.length) return;
    const interactive = queue.findIndex(
      job => job.input.priority !== 'background'
    );
    const job = queue.splice(interactive < 0 ? 0 : interactive, 1)[0];
    active = job;
    try {
      const child =
        options.fork?.() ??
        utilityProcess.fork(
          join(
            app.getAppPath(),
            app.isPackaged ? 'main' : 'node_modules/.dev/main',
            'localTtsWorker.js'
          ),
          [],
          { serviceName: 'Local speech synthesis', stdio: 'ignore' }
        );
      job.child = child;
      child.on('spawn', () => {
        if (active !== job) return;
        try {
          const { requestKey, intent, voiceId } = job.input;
          child.postMessage({
            requestKey,
            intent,
            voiceId,
            resourcesRoot: options.resourcesRoot,
            ...(options.runtimeRoot
              ? { runtimeRoot: options.runtimeRoot }
              : {}),
          });
        } catch {
          finish(job, 'tts_local_worker_failed');
        }
      });
      child.on('message', response => {
        if (response?.requestKey !== job.input.requestKey) return;
        if (response.ok) finish(job, undefined, response.audio);
        else
          finish(
            job,
            /^tts_[a-z0-9_]+$/.test(response.reason)
              ? response.reason
              : 'tts_local_failed'
          );
      });
      child.on('exit', () => finish(job, 'tts_local_worker_exited'));
      child.on('error', () => finish(job, 'tts_local_worker_failed'));
    } catch {
      finish(job, 'tts_local_worker_failed');
    }
  };
  return {
    synthesize: (input: LocalTtsInput): Promise<SpeechAudio> => {
      validateKokoroSpeech(input.intent, input.voiceId);
      if (
        !input.requestKey?.trim() ||
        (input.priority !== undefined &&
          !['interactive', 'background'].includes(input.priority))
      )
        return Promise.reject(new Error('tts_request_invalid'));
      if (disposed) return Promise.reject(new Error('tts_cancelled'));
      if (requests.has(input.requestKey))
        return Promise.reject(new Error('tts_request_invalid'));
      // 最多一个运行任务和八个等待任务，不无界积累模型工作。
      if (requests.size >= 9)
        return Promise.reject(new Error('tts_local_queue_full'));
      return new Promise((resolve, reject) => {
        const timeoutMs = options.timeoutMs ?? 120000;
        const job: TtsJob = {
          input,
          resolve,
          reject,
          deadline: Date.now() + timeoutMs,
          timer: setTimeout(() => finish(job, 'tts_local_timeout'), timeoutMs),
        };
        requests.set(input.requestKey, job);
        queue.push(job);
        drain();
      });
    },
    cancel: (requestKey: string, options?: TtsCancelOptions): boolean => {
      const job = requests.get(requestKey);
      if (!job || (options?.queuedOnly && active === job)) return false;
      finish(job, 'tts_cancelled');
      return true;
    },
    dispose: (): void => {
      // 必须先关闭调度，取消活动任务时不能唤起排队 worker。
      disposed = true;
      for (const job of [...requests.values()]) finish(job, 'tts_cancelled');
    },
  };
};
export type LocalTtsUtilityService = ReturnType<
  typeof createLocalTtsUtilityService
>;
