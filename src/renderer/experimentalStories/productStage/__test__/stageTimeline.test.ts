// 中文：接管必须取消所有后续镜头，离开后不能继续驱动应用。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runStageIntro } from '../stageTimeline';
describe('stage intro', () => {
  afterEach(() => vi.useRealTimers());
  it('uses each scene reading duration before advancing', async () => {
    vi.useFakeTimers();
    const scenes: string[] = [];
    const controller = new AbortController();
    const durationFor = (step: 'overview' | 'evidence' | 'practice') =>
      ({ overview: 200, evidence: 400, practice: 600 })[step];
    const run = runStageIntro(
      controller.signal,
      async step => {
        scenes.push(step);
      },
      durationFor,
      () => false
    );

    await vi.advanceTimersByTimeAsync(199);
    expect(scenes).toEqual(['overview']);
    await vi.advanceTimersByTimeAsync(1);
    expect(scenes).toEqual(['overview', 'evidence']);
    await vi.advanceTimersByTimeAsync(399);
    expect(scenes).toEqual(['overview', 'evidence']);
    await vi.advanceTimersByTimeAsync(1);
    expect(scenes).toEqual(['overview', 'evidence', 'practice']);
    await vi.advanceTimersByTimeAsync(600);
    await run;
    expect(scenes).toEqual(['overview', 'evidence', 'practice']);
  });

  it('holds the remaining reading time while the guide is paused', async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const scenes: string[] = [];
    let paused = false;
    const run = runStageIntro(
      controller.signal,
      async step => {
        scenes.push(step);
      },
      () => 500,
      () => paused
    );

    await vi.advanceTimersByTimeAsync(200);
    paused = true;
    await vi.advanceTimersByTimeAsync(1000);
    expect(scenes).toEqual(['overview']);
    paused = false;
    await vi.advanceTimersByTimeAsync(300);
    expect(scenes).toEqual(['overview', 'evidence']);

    controller.abort();
    await vi.runAllTimersAsync();
    await run;
    expect(scenes).toEqual(['overview', 'evidence']);
  });

  it('stops after takeover during a scene hold', async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const scenes: string[] = [];
    const run = runStageIntro(
      controller.signal,
      async step => {
        scenes.push(step);
      },
      () => 3000,
      () => false
    );
    await vi.advanceTimersByTimeAsync(1);
    controller.abort();
    await vi.runAllTimersAsync();
    await run;
    expect(scenes).toEqual(['overview']);
    expect(vi.getTimerCount()).toBe(0);
  });
  it('does nothing for an already aborted run', async () => {
    const controller = new AbortController(); controller.abort();
    const show = vi.fn();
    await runStageIntro(controller.signal, show, () => 3000, () => false);
    expect(show).not.toHaveBeenCalled();
  });
});
