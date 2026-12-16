/** 中文：Local OCR 两种引擎共用的有限队列和进程生命周期。 */
import type {
  OcrImageInput,
  OcrProviderExecutionOptions,
  OcrProviderResult,
} from 'shared/ocr/types';
import type { LocalOcrWorker, LocalOcrWorkerRequest } from './localOcrProtocol';
interface Job {
  /** 中文：只由主进程构造的输入。 */ request: LocalOcrWorkerRequest;
  /** 中文：成功回调。 */ resolve: (result: OcrProviderResult) => void;
  /** 中文：失败回调。 */ reject: (error: Error) => void;
  /** 中文：含排队时间的总预算计时器。 */ timer: ReturnType<typeof setTimeout>;
  /** 中文：回收 AbortSignal 监听。 */ cleanup: () => void;
}
/** 中文：单个 utility 进程可热复用；取消活动推理、切 Provider 和空闲会卸载。 */
export const createLocalOcrUtilityService = (options: {
  /** 中文：组合根注入 Electron utilityProcess.fork。 */ fork: () => LocalOcrWorker;
  /** 中文：只能按受信模型身份查持久目录。 */ modelRoot: (
    providerId: string
  ) => string;
  /** 中文：整次任务预算，默认30秒。 */ timeoutMs?: number;
  /** 中文：空闲释放时间，默认15秒。 */ idleMs?: number;
  /** 中文：最多等待任务数，默认8。 */ maxQueue?: number;
}) => {
  const queue: Job[] = [];
  let active: Job | undefined;
  let worker: LocalOcrWorker | undefined;
  let workerProvider: string | undefined;
  let spawned = false;
  let idle: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;
  const stop = () => {
    const previous = worker;
    worker = undefined;
    workerProvider = undefined;
    spawned = false;
    clearTimeout(idle);
    previous?.kill();
  };
  const finish = (job: Job, error?: string, result?: OcrProviderResult) => {
    if (active !== job && !queue.includes(job)) return;
    clearTimeout(job.timer);
    job.cleanup();
    const index = queue.indexOf(job);
    if (index >= 0) queue.splice(index, 1);
    if (active === job) {
      active = undefined;
      if (error) stop();
    }
    if (error) job.reject(new Error(error));
    else job.resolve(result ?? {});
    drain();
  };
  const send = () => {
    if (active && worker && spawned) {
      try {
        worker.postMessage(active.request);
      } catch {
        finish(active, 'ocr_local_worker_failed');
      }
    }
  };
  const drain = () => {
    if (disposed || active) return;
    if (!queue.length) {
      clearTimeout(idle);
      idle = setTimeout(stop, options.idleMs ?? 15000);
      idle.unref?.();
      return;
    }
    active = queue.shift()!;
    const providerId = active.request.providerId;
    clearTimeout(idle);
    if (workerProvider !== providerId) stop();
    if (worker) {
      send();
      return;
    }
    try {
      const child = options.fork();
      worker = child;
      workerProvider = providerId;
      child.on('spawn', () => {
        if (worker !== child) return;
        spawned = true;
        send();
      });
      child.on('message', response => {
        if (
          worker !== child ||
          !active ||
          response?.requestId !== active.request.requestId
        )
          return;
        if (response.ok) finish(active, undefined, response.result);
        else
          finish(
            active,
            /^ocr_[a-z0-9_]+$/.test(response.reason)
              ? response.reason
              : 'ocr_local_failed'
          );
      });
      const lost = () => {
        if (worker !== child) return;
        if (active) finish(active, 'ocr_local_worker_failed');
        else stop();
      };
      child.on('exit', lost);
      child.on('error', lost);
    } catch {
      if (active) finish(active, 'ocr_local_worker_failed');
    }
  };
  return {
    recognize(
      /** 中文：本次冻结的 Provider 身份。 */ providerId: string,
      /** 中文：标准截图输入。 */ input: OcrImageInput,
      /** 中文：公共取消信号与关联身份。 */ execution: OcrProviderExecutionOptions = {}
    ): Promise<OcrProviderResult> {
      if (disposed) return Promise.reject(new Error('ocr_local_disposed'));
      if (execution.signal?.aborted)
        return Promise.reject(new Error('ocr_cancelled'));
      if (queue.length >= (options.maxQueue ?? 8))
        return Promise.reject(new Error('ocr_local_queue_full'));
      const requestId = execution.requestId;
      if (
        !requestId ||
        active?.request.requestId === requestId ||
        queue.some(job => job.request.requestId === requestId)
      )
        return Promise.reject(new Error('ocr_request_invalid'));
      let modelRoot: string;
      try {
        modelRoot = options.modelRoot(providerId);
      } catch {
        return Promise.reject(new Error('ocr_local_resources_missing'));
      }
      return new Promise((resolve, reject) => {
        const abort = () => finish(job, 'ocr_cancelled');
        const job: Job = {
          request: { requestId, providerId, modelRoot, input },
          resolve,
          reject,
          timer: setTimeout(
            () => finish(job, 'ocr_local_timeout'),
            options.timeoutMs ?? 30000
          ),
          cleanup: () => execution.signal?.removeEventListener('abort', abort),
        };
        queue.push(job);
        execution.signal?.addEventListener('abort', abort, { once: true });
        drain();
      });
    },
    dispose() {
      disposed = true;
      for (const job of [...queue, ...(active ? [active] : [])])
        finish(job, 'ocr_local_disposed');
      stop();
    },
  };
};
