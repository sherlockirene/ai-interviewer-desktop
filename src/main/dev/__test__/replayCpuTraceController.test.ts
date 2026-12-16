// Electron CPU Trace 控制器单元测试：验证开关、生命周期和输出路径。

import { describe, expect, it, vi } from 'vitest';
import { createReplayCpuTraceController } from '../replayCpuTraceController';

const createHarness = (enabled = true) => {
  const startRecording = vi.fn().mockResolvedValue(undefined);
  const stopRecording = vi.fn().mockResolvedValue('/tmp/trace.json');
  const mkdir = vi.fn().mockResolvedValue(undefined);
  const controller = createReplayCpuTraceController({
    enabled,
    userDataPath: '/tmp/ai-interviewer',
    contentTracing: { startRecording, stopRecording },
    mkdir,
    now: () => new Date('2026-07-13T10:30:34.196Z'),
  });

  return { controller, mkdir, startRecording, stopRecording };
};

describe('createReplayCpuTraceController', () => {
  it('关闭诊断开关时不启动或写入 Trace', async () => {
    const { controller, mkdir, startRecording, stopRecording } =
      createHarness(false);

    await expect(controller.start()).resolves.toEqual({ started: false });
    await expect(controller.stop()).resolves.toEqual({ stopped: false });
    expect(startRecording).not.toHaveBeenCalled();
    expect(stopRecording).not.toHaveBeenCalled();
    expect(mkdir).not.toHaveBeenCalled();
  });

  it('用 8MB 循环缓冲只采集目标 renderer 的关键类别', async () => {
    const { controller, startRecording } = createHarness();

    await expect(controller.start(4321)).resolves.toEqual({ started: true });

    expect(startRecording).toHaveBeenCalledTimes(1);
    expect(startRecording).toHaveBeenCalledWith(
      {
        included_categories: [
          'toplevel',
          'blink.user_timing',
          'renderer.scheduler',
          'disabled-by-default-v8.cpu_profiler',
        ],
        included_process_ids: [4321],
        recording_mode: 'record-continuously',
        trace_buffer_size_in_kb: 8 * 1024,
      }
    );
    const config = startRecording.mock.calls[0]?.[0];
    expect(config?.included_categories).not.toContain('blink');
    expect(config?.included_categories).not.toContain('v8');
    expect(config?.included_categories).not.toContain('devtools.timeline');
  });

  it('已有 Trace 时忽略重复启动', async () => {
    const { controller, startRecording } = createHarness();

    await controller.start();

    await expect(controller.start()).resolves.toEqual({ started: false });
    expect(startRecording).toHaveBeenCalledTimes(1);
  });

  it('停止后将 Trace 写入开发性能诊断目录', async () => {
    const { controller, mkdir, stopRecording } = createHarness();
    await controller.start();

    await expect(controller.stop()).resolves.toEqual({
      stopped: true,
      filePath:
        '/tmp/ai-interviewer/debug/performance/' +
        'replay-cpu-trace-2026-07-13T10-30-34-196Z.json',
    });

    expect(mkdir).toHaveBeenCalledWith(
      '/tmp/ai-interviewer/debug/performance',
      { recursive: true }
    );
    expect(stopRecording).toHaveBeenCalledWith(
      '/tmp/ai-interviewer/debug/performance/' +
        'replay-cpu-trace-2026-07-13T10-30-34-196Z.json'
    );
  });

  it('未启动时停止保持幂等', async () => {
    const { controller, stopRecording } = createHarness();

    await expect(controller.stop()).resolves.toEqual({ stopped: false });
    expect(stopRecording).not.toHaveBeenCalled();
  });
});
