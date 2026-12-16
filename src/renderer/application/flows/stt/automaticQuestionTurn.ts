import { normalizeAutoQuestionSilenceMs } from 'shared/stt/automaticQuestionSilence';

/** 中文：自动定稿依赖的时间配置，与 STT Provider 参数无关。 */
export type AutomaticQuestionTurnOptions = {
  /** 中文：检测到最后一次语音后需要持续静音的毫秒数。 */
  silenceMs: number;
};

/** 中文：一次对方音频活动观察，不包含识别文本和用户凭证。 */
export type AutomaticQuestionTurnObservation = {
  /** 中文：单调递增的当前时间，单位毫秒。 */
  nowMs: number;
  /** 中文：当前帧是否检测到对方语音活动。 */
  speech: boolean;
};

/** 中文：根据语音活动形成候选问题，不负责识别、AI 请求或计费。 */
export const createAutomaticQuestionTurn = (
  /** 中文：一次自动提问轮次的静音定稿阈值。 */
  options: AutomaticQuestionTurnOptions
) => {
  const silenceMs = normalizeAutoQuestionSilenceMs(options.silenceMs);
  let hasSpeech = false;
  let silenceSince: number | null = null;
  let lastTime: number | null = null;
  const reset = () => {
    hasSpeech = false;
    silenceSince = null;
    lastTime = null;
  };
  return {
    reset,
    /** 中文：观察一次音频活动，仅在一轮静音结束时返回一次 true。 */
    observe: ({ nowMs, speech }: AutomaticQuestionTurnObservation): boolean => {
      if (!Number.isFinite(nowMs)) return false;
      if (lastTime !== null && nowMs < lastTime) reset();
      lastTime = nowMs;
      if (speech) {
        hasSpeech = true;
        silenceSince = null;
        return false;
      }
      if (!hasSpeech) return false;
      if (silenceSince === null) {
        silenceSince = nowMs;
        return false;
      }
      if (nowMs - silenceSince < silenceMs) return false;
      hasSpeech = false;
      silenceSince = null;
      return true;
    },
  };
};

/** 中文：候选轮次执行依赖；提交复用调用方现有的收尾和 AI 业务。 */
export type AutomaticQuestionRunnerOptions = AutomaticQuestionTurnOptions & {
  /** 中文：提交已定稿候选，失败返回 false。 */
  submit: () => Promise<boolean>;
  /** 中文：当前会话内一次候选处理成功后的观察回调。 */
  onCompleted?: () => void;
  /** 中文：当前会话内提交失败时的观察回调。 */
  onFailed?: () => void;
};

/** 中文：协调候选提交和会话世代，不负责 Provider 与计费细节。 */
export const createAutomaticQuestionRunner = (
  /** 中文：共享静音阈值和提交回调，并接收轮次生命周期通知。 */
  options: AutomaticQuestionRunnerOptions
) => {
  const turn = createAutomaticQuestionTurn(options);
  let generation = 0;
  let failed = false;
  const launch = () => {
    const current = generation;
    Promise.resolve()
      .then(() => (generation === current ? options.submit() : false))
      .then(success => {
        if (generation !== current) return;
        if (!success) {
          failed = true;
          options.onFailed?.();
          return;
        }
        options.onCompleted?.();
      })
      .catch(() => {
        if (generation !== current) return;
        failed = true;
        options.onFailed?.();
      });
  };
  return {
    /** 中文：采集活动失联后丢弃尚未定稿的观察，不影响已发出的任务。 */
    resetObservation: () => turn.reset(),
    /** 中文：关闭或切换会话时使旧任务结果失效。 */
    reset: () => {
      generation += 1;
      failed = false;
      turn.reset();
    },
    /** 中文：每个定稿轮次独立提交；请求并发上限由问答业务层管理。 */
    observe: (observation: AutomaticQuestionTurnObservation) => {
      if (!turn.observe(observation) || failed) return;
      launch();
    },
  };
};
