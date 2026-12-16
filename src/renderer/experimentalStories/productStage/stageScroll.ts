// 中文：目标只在正式应用内部以可读速度滚入视野，不滚动官网祖先页面。
export function scrollStageTarget(
  element: HTMLElement,
  signal?: AbortSignal,
  duration?: number
): Promise<void> {
  let parent = element.parentElement;
  let scrollParent: HTMLElement | null = null;
  while (parent && parent !== document.body) {
    if (
      /(auto|scroll)/.test(getComputedStyle(parent).overflowY) &&
      parent.scrollHeight > parent.clientHeight
    ) {
      scrollParent = parent;
      break;
    }
    parent = parent.parentElement;
  }
  if (!scrollParent || signal?.aborted) return Promise.resolve();

  const start = scrollParent.scrollTop;
  const maxScroll = scrollParent.scrollHeight - scrollParent.clientHeight;
  const target = Math.max(
    0,
    Math.min(
      maxScroll,
      start +
        element.getBoundingClientRect().top -
        scrollParent.getBoundingClientRect().top -
        72
    )
  );
  if (Math.abs(target - start) < 2) return Promise.resolve();
  const scrollDuration =
    duration ?? Math.min(2800, Math.max(900, Math.abs(target - start) * 1.1));
  if (scrollDuration <= 0) {
    scrollParent.scrollTop = target;
    return Promise.resolve();
  }

  return new Promise(resolve => {
    let frame = 0;
    let beganAt: number | undefined;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(frame);
      signal?.removeEventListener('abort', finish);
      resolve();
    };
    const advance = (time: number) => {
      if (signal?.aborted) return finish();
      beganAt ??= time;
      const progress = Math.min(1, (time - beganAt) / scrollDuration);
      const eased =
        progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2;
      scrollParent.scrollTop = start + (target - start) * eased;
      if (progress >= 1) finish();
      else frame = requestAnimationFrame(advance);
    };
    signal?.addEventListener('abort', finish, { once: true });
    frame = requestAnimationFrame(advance);
  });
}
