// 单题复盘 CPU Trace renderer 协调器测试：验证标记顺序与失败隔离。

import { describe, expect, it, vi } from 'vitest';
import { createReplayCpuTraceDiagnostic } from '../replayCpuTraceDiagnostic';

const createHarness = (enabled = true) => {
  const calls: string[] = [];
  const startTrace = vi.fn(async () => {
    calls.push('trace:start');
    return { started: true };
  });
  const stopTrace = vi.fn(async () => {
    calls.push('trace:stop');
    return { stopped: true, filePath: '/tmp/trace.json' };
  });
  const mark = vi.fn((name: string) => {
    calls.push(`mark:${name}`);
  });
  const scheduleFrame = vi.fn((callback: () => void) => {
    calls.push('frame');
    callback();
  });
  const diagnostic = createReplayCpuTraceDiagnostic({
    enabled,
    startTrace,
    stopTrace,
    mark,
    scheduleFrame,
  });

  return { calls, diagnostic, mark, startTrace, stopTrace };
};

describe('createReplayCpuTraceDiagnostic', () => {
  it('关闭开关时不调用 Trace 或 User Timing', async () => {
    const { diagnostic, mark, startTrace, stopTrace } = createHarness(false);

    await diagnostic.start();
    diagnostic.markGeneratingCommitted();
    diagnostic.markResultReceived();
    diagnostic.markResultCommitted();
    await diagnostic.finishAfterPaint();

    expect(startTrace).not.toHaveBeenCalled();
    expect(stopTrace).not.toHaveBeenCalled();
    expect(mark).not.toHaveBeenCalled();
  });

  it('按请求、提交和最终绘制顺序写入固定标记', async () => {
    const { calls, diagnostic, stopTrace } = createHarness();

    await diagnostic.start();
    diagnostic.markGeneratingCommitted();
    diagnostic.markResultReceived();
    diagnostic.markResultCommitted();
    await diagnostic.finishAfterPaint();

    expect(calls).toEqual([
      'trace:start',
      'mark:replay.review.started',
      'mark:replay.review.generating_committed',
      'mark:replay.review.result_received',
      'mark:replay.review.result_committed',
      'frame',
      'frame',
      'mark:replay.review.finished',
      'trace:stop',
    ]);
    expect(stopTrace).toHaveBeenCalledTimes(1);
  });

  it('相同提交阶段只标记一次', async () => {
    const { diagnostic, mark } = createHarness();
    await diagnostic.start();

    diagnostic.markGeneratingCommitted();
    diagnostic.markGeneratingCommitted();

    expect(mark).toHaveBeenCalledWith(
      'replay.review.generating_committed'
    );
    expect(mark).toHaveBeenCalledTimes(2);
  });

  it('Trace 启动失败不阻断复盘请求', async () => {
    const { diagnostic, mark, startTrace, stopTrace } = createHarness();
    startTrace.mockRejectedValueOnce(new Error('trace unavailable'));

    await expect(diagnostic.start()).resolves.toBeUndefined();
    diagnostic.markResultReceived();
    await diagnostic.finishAfterPaint();

    expect(mark).not.toHaveBeenCalled();
    expect(stopTrace).not.toHaveBeenCalled();
  });
});
