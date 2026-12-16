import { describe, expect, it, vi } from 'vitest';

import { createReplayPerformanceDiagnostic } from '../replayPerformanceDiagnostic';

describe('replayPerformanceDiagnostic', () => {
  it('导出单题复盘的阶段耗时和规模，但不包含业务正文', async () => {
    const writeFile = vi.fn().mockResolvedValue(undefined);
    let now = 100;
    const diagnostic = createReplayPerformanceDiagnostic({
      enabled: true,
      now: () => now,
      writeFile,
    });

    diagnostic.start({ mode: 'interviewer', cardId: 'card-1' });
    now = 132;
    diagnostic.mark('view_model_built', {
      cardCount: 3,
      fieldCount: 8,
      durationMs: 6,
    });
    now = 181;
    diagnostic.mark('react_committed', { cardCount: 3 });
    await diagnostic.finish('settled');

    expect(writeFile).toHaveBeenCalledWith(
      expect.objectContaining({
        diagnosticType: 'replay_single_review_performance',
        mode: 'interviewer',
        cardId: 'card-1',
        totalElapsedMs: 81,
        timeline: [
          expect.objectContaining({ stage: 'single_review_started', elapsedMs: 0 }),
          expect.objectContaining({
            stage: 'view_model_built',
            elapsedMs: 32,
            metrics: { cardCount: 3, fieldCount: 8, durationMs: 6 },
          }),
          expect.objectContaining({ stage: 'react_committed', elapsedMs: 81 }),
        ],
      })
    );
    expect(JSON.stringify(writeFile.mock.calls)).not.toContain('题目正文');
  });

  it('未开启时不记录也不写文件', async () => {
    const writeFile = vi.fn().mockResolvedValue(undefined);
    const diagnostic = createReplayPerformanceDiagnostic({
      enabled: false,
      writeFile,
    });

    diagnostic.start({ mode: 'interviewee', cardId: 'card-1' });
    diagnostic.mark('view_model_built', { cardCount: 1 });
    await diagnostic.finish('settled');

    expect(writeFile).not.toHaveBeenCalled();
  });

  it('未开启时完成动作不等待绘制帧', async () => {
    const scheduleFrame = vi.fn((callback: () => void) => {
      callback();
      return () => undefined;
    });
    const diagnostic = createReplayPerformanceDiagnostic({
      enabled: false,
      scheduleFrame,
    });

    await diagnostic.finishAfterPaint('settled');

    expect(scheduleFrame).not.toHaveBeenCalled();
  });

  it('诊断开启但没有复盘任务时不等待绘制帧', async () => {
    const scheduleFrame = vi.fn((callback: () => void) => {
      callback();
      return () => undefined;
    });
    const diagnostic = createReplayPerformanceDiagnostic({
      enabled: true,
      scheduleFrame,
    });

    await diagnostic.finishAfterPaint('settled');

    expect(scheduleFrame).not.toHaveBeenCalled();
  });

  it('等待两帧后再落盘，以包含最终结果提交后的绘制阶段', async () => {
    const writeFile = vi.fn().mockResolvedValue(undefined);
    const scheduled: Array<() => void> = [];
    const diagnostic = createReplayPerformanceDiagnostic({
      enabled: true,
      writeFile,
      scheduleFrame: callback => {
        scheduled.push(callback);
        return () => undefined;
      },
    });

    diagnostic.start({ mode: 'interviewee', cardId: 'card-1' });
    const pending = diagnostic.finishAfterPaint('settled');

    expect(writeFile).not.toHaveBeenCalled();
    scheduled.shift()?.();
    await Promise.resolve();
    expect(writeFile).not.toHaveBeenCalled();
    scheduled.shift()?.();
    await pending;

    expect(writeFile).toHaveBeenCalledTimes(1);
  });
});
