// 图表绘制共享帧队列：每帧一项，同一画布只保留最新任务。
const jobs = new Map<object, () => void>();
let frame: number | undefined;

const requestNext = () => {
  if (frame !== undefined || jobs.size === 0) return;
  frame = requestAnimationFrame(() => {
    frame = undefined;
    const entry = jobs.entries().next().value;
    if (!entry) return;
    jobs.delete(entry[0]);
    try {
      entry[1]();
    } finally {
      requestNext();
    }
  });
};

/** 返回只取消本次工作的函数，不会删除同一画布后续提交的新工作。 */
export const scheduleChartFrame = (key: object, work: () => void) => {
  if (typeof requestAnimationFrame !== 'function') {
    work();
    return () => {};
  }
  jobs.set(key, work);
  requestNext();
  return () => {
    if (jobs.get(key) !== work) return;
    jobs.delete(key);
    if (jobs.size === 0 && frame !== undefined) {
      cancelAnimationFrame(frame);
      frame = undefined;
    }
  };
};
