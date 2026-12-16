// 复盘 CPU Trace 的开发态 IPC 契约。

/** 主进程 CPU Trace IPC 通道；仅由开发态 preload 暴露。 */
export const REPLAY_CPU_TRACE_IPC_CHANNELS = {
  start: 'dev:replay-cpu-trace:start',
  stop: 'dev:replay-cpu-trace:stop',
} as const;

/** CPU Trace 启动结果。 */
export type ReplayCpuTraceStartResult = {
  /** 本次调用是否真正启动了新 Trace。 */
  started: boolean;
};

/** CPU Trace 停止结果。 */
export type ReplayCpuTraceStopResult = {
  /** 本次调用是否真正停止了活动 Trace。 */
  stopped: boolean;
  /** 成功录制时的绝对输出路径。 */
  filePath?: string;
};
