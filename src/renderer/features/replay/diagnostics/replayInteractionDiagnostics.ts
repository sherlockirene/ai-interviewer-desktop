// Single-card replay interaction diagnostic helpers; disabled unless explicitly enabled.

import type { Logger } from 'lib/logger/Logger';

type ReplayInteractionMode = 'interviewee' | 'interviewer';

/** 单题交互诊断的脱敏运行状态；不保存题目、回答或模型输出。 */
type ReplayInteractionDiagnosticState = {
  /** 本次单题任务所属模式。 */
  mode: ReplayInteractionMode;
  /** 当前卡片稳定标识，仅用于关联同一轮诊断事件。 */
  cardId: string;
  /** 任务开始的单调时间戳。 */
  startedAt: number;
};

export type ReplayInteractionDiagnostic = {
  /** 标记单题请求开始。 */
  start: (input: { mode: ReplayInteractionMode; cardId: string }) => void;
  /** 标记单题请求内部阶段。 */
  mark: (stage: string) => void;
  /** 记录页面收到的点击命中信息。 */
  recordPointerDown: (event: PointerEvent) => void;
};

const getDataMarkers = (target: HTMLElement): string[] =>
  Object.keys(target.dataset).slice(0, 8);

const getAppRegion = (target: Element): string | null => {
  if (typeof window === 'undefined') return null;
  return window.getComputedStyle(target).getPropertyValue('-webkit-app-region') ||
    null;
};

/**
 * 创建仅在显式开关开启时写入的单题交互诊断器。
 * @param input 诊断开关、日志器和可注入时钟。
 */
export const createReplayInteractionDiagnostic = (input: {
  /** 是否由开发环境变量显式启用。 */
  enabled: boolean;
  /** 项目统一日志器，仅写 debug 级别。 */
  logger: Pick<Logger, 'debug'>;
  /** 单调时间来源，便于稳定测试。 */
  now?: () => number;
}): ReplayInteractionDiagnostic => {
  const now = input.now ?? (() => performance.now());
  let active: ReplayInteractionDiagnosticState | undefined;

  const write = (event: string, meta: Record<string, unknown> = {}) => {
    if (!input.enabled || !active) return;
    input.logger.debug('[replay-interaction:diag]', {
      event,
      mode: active.mode,
      cardId: active.cardId,
      elapsedMs: Math.round(now() - active.startedAt),
      ...meta,
    });
  };

  return {
    start: value => {
      if (!input.enabled) return;
      active = { ...value, startedAt: now() };
      write('single_review_started');
    },
    mark: stage => write(stage),
    recordPointerDown: event => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) {
        write('pointer_down', { targetTag: null, targetMarkers: [] });
        return;
      }
      write('pointer_down', {
        targetTag: target.tagName.toLowerCase(),
        targetMarkers: getDataMarkers(target),
        targetAppRegion: getAppRegion(target),
        parentAppRegion: target.parentElement
          ? getAppRegion(target.parentElement)
          : null,
        hasSessionProgressOverlay: Boolean(
          document.querySelector('[data-session-review-progress-overlay]')
        ),
      });
    },
  };
};
