// 包内固定音频冒烟的主线程心跳；只记录时序，不记录音频或识别文本。
export interface ResponsivenessEvidence {
  elapsedMs: number;
  ticks: number;
  maxGapMs: number;
}

export const measureResponsiveness = async (
  action: () => Promise<void>
): Promise<ResponsivenessEvidence> => {
  const start = Date.now();
  let last = start;
  let ticks = 0;
  let maxGapMs = 0;
  const sample = () => {
    const now = Date.now();
    maxGapMs = Math.max(maxGapMs, now - last);
    last = now;
  };
  const timer = setInterval(() => {
    ticks++;
    sample();
  }, 10);
  try {
    await action();
    sample();
    return { elapsedMs: Date.now() - start, ticks, maxGapMs };
  } finally {
    clearInterval(timer);
  }
};
