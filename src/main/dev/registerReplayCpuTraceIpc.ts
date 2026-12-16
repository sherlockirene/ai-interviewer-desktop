// 注册开发态复盘 CPU Trace IPC，并将录制生命周期收口到主进程。

import { mkdir } from 'node:fs/promises';
import { app, contentTracing, ipcMain } from 'electron';
import type { Logger } from 'lib/logger/Logger';
import { REPLAY_CPU_TRACE_IPC_CHANNELS } from 'shared/dev/replayCpuTrace';
import { createReplayCpuTraceController } from './replayCpuTraceController';

/** 注册复盘卡顿定位所需的 CPU Trace IPC。 */
export const registerReplayCpuTraceIpc = (
  /** 主进程日志器；只记录生命周期和输出路径，不记录业务内容。 */
  logger: Logger
): void => {
  const controller = createReplayCpuTraceController({
    enabled: process.env.AI_REPLAY_CPU_TRACE === '1',
    userDataPath: app.getPath('userData'),
    contentTracing,
    mkdir,
  });

  ipcMain.handle(REPLAY_CPU_TRACE_IPC_CHANNELS.start, async event => {
    const result = await controller.start(event.sender.getOSProcessId());
    if (result.started) {
      logger.info('replay.cpu_trace.started', {
        module: 'replay',
        operation: 'cpuTraceStart',
      });
    }
    return result;
  });

  ipcMain.handle(REPLAY_CPU_TRACE_IPC_CHANNELS.stop, async () => {
    const result = await controller.stop();
    if (result.stopped) {
      logger.info('replay.cpu_trace.written', {
        module: 'replay',
        operation: 'cpuTraceStop',
        path: result.filePath,
      });
    }
    return result;
  });
};
