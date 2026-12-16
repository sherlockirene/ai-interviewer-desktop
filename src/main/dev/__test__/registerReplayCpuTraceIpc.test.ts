// 复盘 CPU Trace IPC 注册测试：验证开发开关与主进程桥接。

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Logger } from 'lib/logger/Logger';
import { registerReplayCpuTraceIpc } from '../registerReplayCpuTraceIpc';

const { handlers, mkdir, startRecording, stopRecording } = vi.hoisted(() => ({
  handlers: new Map<string, (...args: unknown[]) => unknown>(),
  startRecording: vi.fn().mockResolvedValue(undefined),
  stopRecording: vi.fn().mockResolvedValue('/tmp/trace.json'),
  mkdir: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('electron', () => ({
  app: { getPath: vi.fn().mockReturnValue('/tmp/ai-interviewer') },
  contentTracing: { startRecording, stopRecording },
  ipcMain: {
    handle: (channel: string, handler: (...args: unknown[]) => unknown) => {
      handlers.set(channel, handler);
    },
  },
}));

vi.mock('node:fs/promises', () => ({ mkdir }));

const createLogger = (): Logger => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
});

describe('registerReplayCpuTraceIpc', () => {
  const originalFlag = process.env.AI_REPLAY_CPU_TRACE;

  afterEach(() => {
    process.env.AI_REPLAY_CPU_TRACE = originalFlag;
    handlers.clear();
    startRecording.mockClear();
    stopRecording.mockClear();
    mkdir.mockClear();
  });

  it('注册启动和停止通道并返回 Trace 文件路径', async () => {
    process.env.AI_REPLAY_CPU_TRACE = '1';
    registerReplayCpuTraceIpc(createLogger());

    const start = handlers.get('dev:replay-cpu-trace:start');
    const stop = handlers.get('dev:replay-cpu-trace:stop');

    await expect(
      start?.({ sender: { getOSProcessId: () => 4321 } })
    ).resolves.toEqual({ started: true });
    await expect(stop?.({})).resolves.toEqual(
      expect.objectContaining({
        stopped: true,
        filePath: expect.stringContaining('/debug/performance/'),
      })
    );
    expect(startRecording).toHaveBeenCalledTimes(1);
    expect(startRecording.mock.calls[0]?.[0]?.included_process_ids).toEqual([
      4321,
    ]);
    expect(stopRecording).toHaveBeenCalledTimes(1);
  });

  it('未显式启用时通道保持无副作用', async () => {
    process.env.AI_REPLAY_CPU_TRACE = '0';
    registerReplayCpuTraceIpc(createLogger());

    const start = handlers.get('dev:replay-cpu-trace:start');

    await expect(
      start?.({ sender: { getOSProcessId: () => 4321 } })
    ).resolves.toEqual({ started: false });
    expect(startRecording).not.toHaveBeenCalled();
  });
});
