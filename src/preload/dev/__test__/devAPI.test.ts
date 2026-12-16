import { afterEach, describe, expect, it, vi } from 'vitest';

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));

vi.mock('electron', () => ({
  ipcRenderer: { invoke },
  shell: { openPath: vi.fn() },
}));

import { createDevAPI } from '../devAPI';

describe('createDevAPI diagnostics switches', () => {
  const originalPerformanceDiagnostic =
    process.env.AI_REPLAY_PERFORMANCE_DIAGNOSTIC;
  const originalInteractionDiagnostic =
    process.env.AI_REPLAY_INTERACTION_DIAGNOSTIC;
  const originalCpuTrace = process.env.AI_REPLAY_CPU_TRACE;

  afterEach(() => {
    process.env.AI_REPLAY_PERFORMANCE_DIAGNOSTIC =
      originalPerformanceDiagnostic;
    process.env.AI_REPLAY_INTERACTION_DIAGNOSTIC = originalInteractionDiagnostic;
    process.env.AI_REPLAY_CPU_TRACE = originalCpuTrace;
    invoke.mockReset();
  });

  it.each([
    [undefined, false],
    ['0', false],
    ['true', false],
    ['1', true],
  ])('只在性能诊断开关为 %s 时启用', (value, expected) => {
    process.env.AI_REPLAY_PERFORMANCE_DIAGNOSTIC = value;

    expect(createDevAPI().isReplayPerformanceDiagnosticEnabled()).toBe(
      expected
    );
  });

  it('独立读取交互诊断开关', () => {
    process.env.AI_REPLAY_INTERACTION_DIAGNOSTIC = '1';
    process.env.AI_REPLAY_PERFORMANCE_DIAGNOSTIC = '0';

    const api = createDevAPI();

    expect(api.isReplayInteractionDiagnosticEnabled()).toBe(true);
    expect(api.isReplayPerformanceDiagnosticEnabled()).toBe(false);
  });

  it.each([
    [undefined, false],
    ['0', false],
    ['true', false],
    ['1', true],
  ])('只在 CPU Trace 开关为 %s 时启用', (value, expected) => {
    process.env.AI_REPLAY_CPU_TRACE = value;

    expect(createDevAPI().isReplayCpuTraceEnabled()).toBe(expected);
  });

  it('通过固定 IPC 通道启动和停止 CPU Trace', async () => {
    invoke
      .mockResolvedValueOnce({ started: true })
      .mockResolvedValueOnce({ stopped: true, filePath: '/tmp/trace.json' });
    const api = createDevAPI();

    await expect(api.startReplayCpuTrace()).resolves.toEqual({ started: true });
    await expect(api.stopReplayCpuTrace()).resolves.toEqual({
      stopped: true,
      filePath: '/tmp/trace.json',
    });
    expect(invoke).toHaveBeenNthCalledWith(
      1,
      'dev:replay-cpu-trace:start'
    );
    expect(invoke).toHaveBeenNthCalledWith(2, 'dev:replay-cpu-trace:stop');
  });
});
