// Development-only helpers for preload verification flows.

import { ipcRenderer, shell } from 'electron';
import {
  REPLAY_CPU_TRACE_IPC_CHANNELS,
  type ReplayCpuTraceStartResult,
  type ReplayCpuTraceStopResult,
} from 'shared/dev/replayCpuTrace';

/**
 * Create the dev-only API surface exposed to the renderer.
 */
export const createDevAPI = () => {
  return {
    /** 向 renderer 显式传递性能诊断开关，避免受 Vite 环境隔离影响。 */
    isReplayPerformanceDiagnosticEnabled: () =>
      process.env.AI_REPLAY_PERFORMANCE_DIAGNOSTIC === '1',
    /** 向 renderer 显式传递交互诊断开关，避免受 Vite 环境隔离影响。 */
    isReplayInteractionDiagnosticEnabled: () =>
      process.env.AI_REPLAY_INTERACTION_DIAGNOSTIC === '1',
    /** 向 renderer 显式传递 CPU Trace 开关。 */
    isReplayCpuTraceEnabled: () => process.env.AI_REPLAY_CPU_TRACE === '1',
    /** 请求主进程启动当前 renderer 的 CPU Trace。 */
    startReplayCpuTrace: () =>
      ipcRenderer.invoke(
        REPLAY_CPU_TRACE_IPC_CHANNELS.start
      ) as Promise<ReplayCpuTraceStartResult>,
    /** 请求主进程停止 CPU Trace 并返回输出路径。 */
    stopReplayCpuTrace: () =>
      ipcRenderer.invoke(
        REPLAY_CPU_TRACE_IPC_CHANNELS.stop
      ) as Promise<ReplayCpuTraceStopResult>,
    getDefaultRecordingPath: () => {
      const separator = process.platform === 'win32' ? '\\' : '/';
      const home = process.env.HOME ?? process.env.USERPROFILE ?? '';
      const downloads = home
        ? `${home}${separator}Downloads`
        : `${separator}Downloads`;
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      return `${downloads}${separator}ai-interviewer-recording-${timestamp}.wav`;
    },
    openPath: (targetPath: string) => shell.openPath(targetPath),
  };
};
