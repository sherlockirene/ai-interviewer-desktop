// 中文：导览先移动可见指针、短暂停顿，再触发正式界面的 DOM 点击。
export interface StageGuideCursorState {
  x: number;
  y: number;
  visible: boolean;
  pressing: boolean;
}
export type StageGuideCursorUpdate = (cursor: StageGuideCursorState) => void;
export interface StageGuideTiming {
  travel: number;
  press: number;
  settle: number;
}

const DEFAULT_TIMING: StageGuideTiming = {
  travel: 640,
  press: 150,
  settle: 280,
};

function waitForStage(signal: AbortSignal, duration: number): Promise<boolean> {
  return new Promise(resolve => {
    let finished = false;
    const finish = (completed: boolean) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      resolve(completed);
    };
    const abort = () => finish(false);
    const timer = setTimeout(() => finish(true), duration);
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) abort();
  });
}

/** 演示一次真实界面点击；返回 false 表示导览被用户接管或中断。 */
export async function clickWithStageGuide(
  element: HTMLElement,
  signal: AbortSignal,
  updateCursor: StageGuideCursorUpdate,
  timing: StageGuideTiming = DEFAULT_TIMING
): Promise<boolean> {
  if (signal.aborted) return false;
  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;

  const position = {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  };
  const start = { x: window.innerWidth - 68, y: window.innerHeight - 64 };
  updateCursor({ ...start, visible: true, pressing: false });
  if (!(await waitForStage(signal, 100))) {
    updateCursor({ ...start, visible: false, pressing: false });
    return false;
  }
  updateCursor({ ...position, visible: true, pressing: false });
  if (!(await waitForStage(signal, timing.travel))) {
    updateCursor({ ...position, visible: false, pressing: false });
    return false;
  }
  updateCursor({ ...position, visible: true, pressing: true });
  if (!(await waitForStage(signal, timing.press))) {
    updateCursor({ ...position, visible: false, pressing: false });
    return false;
  }
  element.click();
  updateCursor({ ...position, visible: true, pressing: false });
  if (!(await waitForStage(signal, timing.settle))) {
    updateCursor({ ...position, visible: false, pressing: false });
    return false;
  }
  return true;
}
