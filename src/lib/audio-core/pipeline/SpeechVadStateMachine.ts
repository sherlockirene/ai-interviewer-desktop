// 增量语音帧的统一在线 VAD 状态机。

/** 在线 VAD 的时序策略。 */
export type SpeechVadConfig = {
  /** 最短有效语音时长，单位毫秒。 */
  minSpeechMs: number;
  /** 语音结束后的保留时间，单位毫秒。 */
  hangoverMs: number;
  /** 单个检测帧时长，单位毫秒。 */
  frameMs: number;
  /** 首个语音帧之前保留的音频，单位毫秒。 */
  preRollMs?: number;
  /** 相邻片段允许合并的最大间隔，单位毫秒。 */
  mergeGapMs?: number;
};

/** 输入在线 VAD 状态机的单帧判断。 */
export type SpeechVadFrame = {
  /** 当前帧在本实例时间轴上的起点，单位毫秒。 */
  tsMs: number;
  /** 当前帧是否包含有效语音。 */
  speechActive: boolean;
};

/** 在线 VAD 状态机输出的封口语音片段。 */
export type SpeechVadSegment = {
  /** 片段起点，单位毫秒。 */
  startMs: number;
  /** 片段终点，单位毫秒。 */
  endMs: number;
  /** 片段时长，单位毫秒。 */
  durationMs: number;
};

type SpeechVadMode = 'idle' | 'in_speech' | 'hangover';

/** 在线 VAD 当前运行状态。 */
type SpeechVadState = {
  /** 当前识别阶段。 */
  mode: SpeechVadMode;
  /** 当前候选片段起点。 */
  segmentStartMs: number | null;
  /** 最近语音帧时间。 */
  lastSpeechTsMs: number | null;
  /** 当前 hangover 起点。 */
  hangoverStartMs: number | null;
};

const normalizeConfig = (config: SpeechVadConfig): SpeechVadConfig => ({
  minSpeechMs: Math.max(0, Math.floor(config.minSpeechMs)),
  hangoverMs: Math.max(0, Math.floor(config.hangoverMs)),
  frameMs: Math.max(1, Math.floor(config.frameMs)),
  preRollMs: Math.max(0, Math.floor(config.preRollMs ?? 0)),
  mergeGapMs: Math.max(0, Math.floor(config.mergeGapMs ?? 0)),
});

const resetState = (): SpeechVadState => ({
  mode: 'idle',
  segmentStartMs: null,
  lastSpeechTsMs: null,
  hangoverStartMs: null,
});

const sameConfig = (a: SpeechVadConfig, b: SpeechVadConfig): boolean =>
  a.minSpeechMs === b.minSpeechMs &&
  a.hangoverMs === b.hangoverMs &&
  a.frameMs === b.frameMs &&
  a.preRollMs === b.preRollMs &&
  a.mergeGapMs === b.mergeGapMs;

/**
 * 创建隔离的在线 VAD 状态机。
 * @param initial 首次使用的时序策略，可在运行期无损更新。
 */
export const createSpeechVadStateMachine = (initial: SpeechVadConfig) => {
  let config = normalizeConfig(initial);
  let state = resetState();
  let pendingSegment: SpeechVadSegment | null = null;

  const finalizeSegment = (endMs: number): SpeechVadSegment | null => {
    if (state.segmentStartMs === null) {
      state = resetState();
      return null;
    }
    const normalizedEnd = Math.max(endMs, state.segmentStartMs);
    const durationMs = Math.max(0, normalizedEnd - state.segmentStartMs);
    const segment =
      durationMs >= config.minSpeechMs
        ? { startMs: state.segmentStartMs, endMs: normalizedEnd, durationMs }
        : null;
    state = resetState();
    return segment;
  };

  return {
    process: (frame: SpeechVadFrame): SpeechVadSegment[] => {
      const emitted: SpeechVadSegment[] = [];
      const releasePendingSegmentIfGapExceeded = () => {
        if (
          pendingSegment &&
          frame.tsMs - pendingSegment.endMs > (config.mergeGapMs ?? 0)
        ) {
          emitted.push(pendingSegment);
          pendingSegment = null;
        }
      };
      const queueOrEmitSegment = (segment: SpeechVadSegment) => {
        if ((config.mergeGapMs ?? 0) <= 0) {
          emitted.push(segment);
        } else {
          pendingSegment = segment;
        }
      };

      if (state.mode === 'idle') {
        releasePendingSegmentIfGapExceeded();
        if (frame.speechActive) {
          if (
            pendingSegment &&
            frame.tsMs - pendingSegment.endMs <= (config.mergeGapMs ?? 0)
          ) {
            state.segmentStartMs = pendingSegment.startMs;
            pendingSegment = null;
          } else {
            state.segmentStartMs = Math.max(
              0,
              frame.tsMs - (config.preRollMs ?? 0)
            );
          }
          state.mode = 'in_speech';
          state.lastSpeechTsMs = frame.tsMs;
        }
        return emitted;
      }

      if (state.mode === 'in_speech') {
        if (frame.speechActive) {
          state.lastSpeechTsMs = frame.tsMs;
        } else {
          state.mode = 'hangover';
          state.hangoverStartMs = frame.tsMs;
        }
        return emitted;
      }

      if (frame.speechActive) {
        state.mode = 'in_speech';
        state.lastSpeechTsMs = frame.tsMs;
        state.hangoverStartMs = null;
        return emitted;
      }
      const hangoverStart = state.hangoverStartMs ?? frame.tsMs;
      if (frame.tsMs - hangoverStart < config.hangoverMs) {
        return emitted;
      }
      const lastSpeechTs = state.lastSpeechTsMs ?? hangoverStart;
      const segment = finalizeSegment(lastSpeechTs + config.hangoverMs);
      if (segment) {
        queueOrEmitSegment(segment);
      }
      return emitted;
    },
    flush: (tsMs: number): SpeechVadSegment[] => {
      const emitted: SpeechVadSegment[] = [];
      if (state.mode === 'idle') {
        if (pendingSegment) {
          emitted.push(pendingSegment);
          pendingSegment = null;
        }
        return emitted;
      }
      const segment = finalizeSegment(tsMs);
      if (segment) {
        if ((config.mergeGapMs ?? 0) <= 0) {
          emitted.push(segment);
        } else {
          pendingSegment = segment;
        }
      }
      if (pendingSegment) {
        emitted.push(pendingSegment);
        pendingSegment = null;
      }
      return emitted;
    },
    updateConfig: (next: SpeechVadConfig): void => {
      const normalized = normalizeConfig(next);
      if (!sameConfig(config, normalized)) {
        config = normalized;
      }
    },
    reset: (): void => {
      state = resetState();
      pendingSegment = null;
    },
    snapshot: () => ({ mode: state.mode }) as const,
  };
};

export type SpeechVadStateMachine = ReturnType<
  typeof createSpeechVadStateMachine
>;
