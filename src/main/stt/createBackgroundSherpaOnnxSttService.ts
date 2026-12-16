// 本地模型独立进程客户端：主线程只处理生命周期和异步消息。
import { join } from 'node:path';
import { app, utilityProcess } from 'electron';
import type { SherpaOnnxRuntimeEvent } from 'shared/stt/sherpaOnnxRuntime';
import type { SherpaOnnxSttService } from './SherpaOnnxSttService';
import type {
  SherpaUtilityCommand,
  SherpaUtilityRequest,
  SherpaUtilityResponse,
} from './sherpaOnnxUtilityProtocol';

interface ModelProcess {
  on(event: 'spawn', listener: () => void): unknown;
  on(event: 'exit', listener: (code: number) => void): unknown;
  on(
    event: 'message',
    listener: (message: SherpaUtilityResponse) => void
  ): unknown;
  on(event: 'error', listener: (...args: unknown[]) => void): unknown;
  postMessage(message: SherpaUtilityRequest): void;
  kill(): boolean;
}
type Pending = {
  resolve: (events: readonly SherpaOnnxRuntimeEvent[]) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};
type ModelSession = {
  child: ModelProcess;
  pending: Map<number, Pending>;
  started: Promise<void>;
  disposed: boolean;
  rejectStart: (error: unknown) => void;
  startTimer: ReturnType<typeof setTimeout>;
  exited: Promise<void>;
};
const failure = (reason: string) =>
  Object.assign(new Error(reason), {
    code: reason === 'stt_cancelled' ? 'cancelled' : 'provider_error',
    reason,
  });

/** 每个会话独享模型进程，取消冷启动不会影响另一个正在识别的会话。 */
export const createBackgroundSherpaOnnxSttService = (options: {
  resourcesRoot: string;
  /** 中文：可执行模块必须从安装包读取。 */
  runtimeRoot?: string;
  fork?: () => ModelProcess;
  timeoutMs?: number;
  workerPath?: string;
}): SherpaOnnxSttService => {
  const sessions = new Map<string, ModelSession>();
  let requestId = 0;
  const dispose = (id: string, session: ModelSession, reason: string) => {
    if (session.disposed) return;
    session.disposed = true;
    clearTimeout(session.startTimer);
    session.rejectStart(failure(reason));
    if (sessions.get(id) === session) sessions.delete(id);
    for (const pending of session.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(failure(reason));
    }
    session.pending.clear();
    session.child.kill();
  };
  const request = (
    id: string,
    session: ModelSession,
    command: SherpaUtilityCommand
  ) =>
    new Promise<readonly SherpaOnnxRuntimeEvent[]>((resolve, reject) => {
      if (session.disposed) {
        reject(failure('stt_not_running'));
        return;
      }
      const current = ++requestId;
      const timer = setTimeout(
        () => dispose(id, session, 'local_stt_worker_timeout'),
        options.timeoutMs ?? 60_000
      );
      session.pending.set(current, { resolve, reject, timer });
      try {
        session.child.postMessage({ ...command, requestId: current });
      } catch {
        dispose(id, session, 'local_stt_worker_failed');
      }
    });
  const get = (id: string) => {
    const session = sessions.get(id);
    if (!session || session.disposed) throw failure('stt_not_running');
    return session;
  };
  const waitForExit = async (session: ModelSession) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        session.exited,
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(failure('local_stt_worker_shutdown_timeout')),
            3000
          );
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  };
  return {
    start: input => {
      const previous = sessions.get(input.sessionId);
      if (previous) return previous.started;
      const child =
        options.fork?.() ??
        utilityProcess.fork(
          options.workerPath ??
            join(
              app.getAppPath(),
              app.isPackaged ? 'main' : 'node_modules/.dev/main',
              'localSttWorker.js'
            ),
          [],
          { serviceName: 'Local speech recognition', stdio: 'ignore' }
        );
      let resolveStart!: () => void;
      let rejectStart!: (error: unknown) => void;
      const started = new Promise<void>((resolve, reject) => {
        resolveStart = resolve;
        rejectStart = reject;
      });
      let resolveExit!: () => void;
      const exited = new Promise<void>(resolve => {
        resolveExit = resolve;
      });
      const startTimer = setTimeout(
        () => dispose(input.sessionId, session, 'local_stt_worker_timeout'),
        options.timeoutMs ?? 60_000
      );
      const session: ModelSession = {
        child,
        pending: new Map(),
        started,
        disposed: false,
        rejectStart,
        startTimer,
        exited,
      };
      sessions.set(input.sessionId, session);
      child.on('message', response => {
        const pending = session.pending.get(response?.requestId);
        if (!pending || session.disposed) return;
        clearTimeout(pending.timer);
        session.pending.delete(response.requestId);
        if (response.ok) pending.resolve(response.events);
        else {
          pending.reject(failure(response.error));
          dispose(input.sessionId, session, response.error);
        }
      });
      child.on('exit', () => {
        resolveExit();
        rejectStart(failure('local_stt_worker_exited'));
        dispose(input.sessionId, session, 'local_stt_worker_exited');
      });
      child.on('error', () =>
        dispose(input.sessionId, session, 'local_stt_worker_failed')
      );
      child.on('spawn', () => {
        if (session.disposed) {
          child.kill();
          return;
        }
        void request(input.sessionId, session, {
          command: 'start',
          resourcesRoot: options.resourcesRoot,
          ...(options.runtimeRoot ? { runtimeRoot: options.runtimeRoot } : {}),
          input,
        }).then(() => {
          clearTimeout(startTimer);
          resolveStart();
        }, rejectStart);
      });
      // 进程尚未 spawn 时也可取消；启动 Promise 不等待模型加载。
      started.catch(() => {
        if (!session.disposed)
          dispose(input.sessionId, session, 'local_stt_worker_failed');
      });
      return started;
    },
    sendAudio: async input =>
      request(input.sessionId, get(input.sessionId), {
        command: 'sendAudio',
        input,
      }),
    finish: async sessionId => {
      const session = get(sessionId);
      try {
        return await request(sessionId, session, {
          command: 'finish',
          sessionId,
        });
      } finally {
        dispose(sessionId, session, 'stt_cancelled');
        await waitForExit(session);
      }
    },
    close: async sessionId => {
      const session = sessions.get(sessionId);
      if (session) {
        dispose(sessionId, session, 'stt_cancelled');
        await waitForExit(session);
      }
    },
    shutdown: async () => {
      const owned = [...sessions.entries()];
      for (const [id, session] of owned) {
        dispose(id, session, 'stt_cancelled');
      }
      await Promise.all(owned.map(([, session]) => waitForExit(session)));
    },
  };
};
