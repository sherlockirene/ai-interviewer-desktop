// 开发态 Electron CPU Trace 控制器：隔离 contentTracing 生命周期与文件输出。

import { join } from 'node:path';
import type {
  ReplayCpuTraceStartResult,
  ReplayCpuTraceStopResult,
} from 'shared/dev/replayCpuTrace';

/** Electron contentTracing 在本模块需要的最小能力。 */
type ReplayContentTracing = {
  /** 使用固定类别启动目标 renderer Trace。 */
  startRecording: (options: {
    /** 仅保留定位 renderer 主线程卡顿所需的类别。 */
    included_categories: string[];
    /** 仅采集触发 IPC 的 renderer 进程。 */
    included_process_ids?: number[];
    /** 循环覆盖旧事件，确保请求结束前的卡顿仍在缓冲区。 */
    recording_mode: 'record-continuously';
    /** Chromium 原始 Trace 缓冲区上限，避免生成百兆文件。 */
    trace_buffer_size_in_kb: number;
  }) => Promise<void>;
  /** 停止 Trace，并将结果写入给定文件。 */
  stopRecording: (filePath: string) => Promise<string>;
};

/** CPU Trace 控制器创建参数。 */
type CreateReplayCpuTraceControllerInput = {
  /** 是否由开发环境变量显式启用。 */
  enabled: boolean;
  /** Electron userData 根目录。 */
  userDataPath: string;
  /** Electron contentTracing 适配器。 */
  contentTracing: ReplayContentTracing;
  /** 递归创建目录的文件系统适配器。 */
  mkdir: (path: string, options: { recursive: true }) => Promise<unknown>;
  /** 文件名时间来源，测试中注入固定时间。 */
  now?: () => Date;
};

/** Electron 全局只能存在一条 contentTracing 录制，因此显式维护串行状态。 */
type ReplayCpuTraceState = 'idle' | 'starting' | 'recording' | 'stopping';

const REPLAY_TRACE_CATEGORIES = [
  'toplevel',
  'blink.user_timing',
  'renderer.scheduler',
  'disabled-by-default-v8.cpu_profiler',
];

const REPLAY_TRACE_BUFFER_SIZE_IN_KB = 8 * 1024;

/** 创建只服务于复盘卡顿定位的开发态 CPU Trace 控制器。 */
export const createReplayCpuTraceController = (
  input: CreateReplayCpuTraceControllerInput
) => {
  let state: ReplayCpuTraceState = 'idle';
  const now = input.now ?? (() => new Date());

  return {
    /** 启动一次目标 renderer Trace；重复调用保持幂等。 */
    start: async (
      /** 触发诊断的 renderer 操作系统进程 ID。 */
      rendererProcessId?: number
    ): Promise<ReplayCpuTraceStartResult> => {
      if (!input.enabled || state !== 'idle') {
        return { started: false };
      }
      state = 'starting';
      try {
        await input.contentTracing.startRecording({
          included_categories: REPLAY_TRACE_CATEGORIES,
          ...(rendererProcessId
            ? { included_process_ids: [rendererProcessId] }
            : {}),
          recording_mode: 'record-continuously',
          trace_buffer_size_in_kb: REPLAY_TRACE_BUFFER_SIZE_IN_KB,
        });
        state = 'recording';
        return { started: true };
      } catch (error) {
        state = 'idle';
        throw error;
      }
    },
    /** 停止活动 Trace 并返回固定输出路径；未启动时保持幂等。 */
    stop: async (): Promise<ReplayCpuTraceStopResult> => {
      if (!input.enabled || state !== 'recording') {
        return { stopped: false };
      }
      state = 'stopping';
      const outputDirectory = join(input.userDataPath, 'debug', 'performance');
      const timestamp = now().toISOString().replace(/[:.]/g, '-');
      const filePath = join(
        outputDirectory,
        `replay-cpu-trace-${timestamp}.json`
      );
      try {
        await input.mkdir(outputDirectory, { recursive: true });
        await input.contentTracing.stopRecording(filePath);
        state = 'idle';
        return { stopped: true, filePath };
      } catch (error) {
        state = 'idle';
        throw error;
      }
    },
  };
};
