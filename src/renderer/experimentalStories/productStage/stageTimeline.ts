// 中文：可取消的宣传时间线，不持有产品状态。
export type StageStep = 'overview' | 'evidence' | 'practice';
const pausePollMs = 100;

export function holdStageNarration(
  signal: AbortSignal,
  durationMs: number,
  isPaused: () => boolean
): Promise<void> {
  return new Promise(resolve => {
    let remaining = Math.max(0, durationMs);
    let startedAt = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      if (timer !== undefined) clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      resolve();
    };
    const tick = () => {
      if (signal.aborted || remaining <= 0) return finish();
      startedAt = Date.now();
      timer = setTimeout(
        () => {
          if (!isPaused()) remaining -= Date.now() - startedAt;
          tick();
        },
        Math.min(pausePollMs, remaining)
      );
    };
    signal.addEventListener('abort', finish, { once: true });
    tick();
  });
}
/** 每步等真实界面就绪后停留；接管由调用者同时取消驱动。 */
export async function runStageIntro(
  signal: AbortSignal,
  show: (step: StageStep) => Promise<void>,
  durationFor: (step: StageStep) => number,
  isPaused: () => boolean
): Promise<void> {
  for (const step of ['overview', 'evidence', 'practice'] as const) {
    if (signal.aborted) return;
    await show(step);
    if (signal.aborted) return;
    await holdStageNarration(signal, durationFor(step), isPaused);
  }
}
