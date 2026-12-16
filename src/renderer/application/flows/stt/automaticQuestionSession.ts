import {
  type AutomaticQuestionRunnerOptions,
  createAutomaticQuestionRunner,
} from './automaticQuestionTurn';

/** 中文：把真实音频活动订阅连接到自动轮次，提交由业务方注入。 */
export type AutomaticQuestionSessionOptions = AutomaticQuestionRunnerOptions & {
  /** 中文：订阅对方音频语音活动，返回解绑函数。 */
  subscribe: (listener: (speech: boolean) => void) => () => void;
  /** 中文：提供单调毫秒时间，测试可注入可控时钟。 */
  now: () => number;
};

/** 中文：负责订阅和时间推进；不持有音频数据、Provider 或账单。 */
export const createAutomaticQuestionSession = (
  /** 中文：本会话的静音规则、提交用例、活动订阅与可控时钟。 */
  options: AutomaticQuestionSessionOptions
) => {
  const runner = createAutomaticQuestionRunner(options);
  let active = false;
  let speech = false;
  let lastActivityAt: number | null = null;
  let unsubscribe: (() => void) | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  const observe = () => {
    if (!active || lastActivityAt === null) return;
    const nowMs = options.now();
    if (nowMs - lastActivityAt > 1000 || nowMs < lastActivityAt) {
      lastActivityAt = null;
      runner.resetObservation();
      return;
    }
    runner.observe({ nowMs, speech });
  };
  return {
    /** 中文：一次会话只订阅一次，静音期间定时推进判定。 */
    start: () => {
      if (active) return;
      active = true;
      unsubscribe = options.subscribe(value => {
        if (active) {
          speech = value;
          lastActivityAt = options.now();
          observe();
        }
      });
      timer = setInterval(observe, 100);
    },
    /** 中文：解除订阅并使在途结果失效，不自动发起费用请求。 */
    stop: () => {
      active = false;
      if (timer) clearInterval(timer);
      timer = null;
      unsubscribe?.();
      unsubscribe = null;
      speech = false;
      lastActivityAt = null;
      runner.reset();
    },
  };
};
