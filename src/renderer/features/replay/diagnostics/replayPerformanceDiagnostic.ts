// 单题复盘性能诊断：只记录阶段耗时和规模，绝不记录题目、回答或模型输出。

type ReplayInteractionMode = 'interviewee' | 'interviewer';

/** 单个阶段的性能数据；metrics 只允许数字，避免业务正文进入诊断文件。 */
type ReplayPerformanceTimelineEvent = {
  /** 阶段名称，用于关联状态写入、ViewModel 构建和 React 提交。 */
  stage: string;
  /** 相对本次单题任务起点的单调耗时。 */
  elapsedMs: number;
  /** 阶段规模或局部耗时，不包含任何文本内容。 */
  metrics?: Record<string, number>;
};

/** 一次单题复盘的内存诊断上下文。 */
type ReplayPerformanceDiagnosticState = {
  /** 本次任务的产品模式。 */
  mode: ReplayInteractionMode;
  /** 当前卡片稳定标识，仅用于关联同一份诊断。 */
  cardId: string;
  /** 本次任务起点的单调时钟。 */
  startedAt: number;
  /** 按时间顺序保存的脱敏阶段事件。 */
  timeline: ReplayPerformanceTimelineEvent[];
};

export type ReplayPerformanceDiagnostic = {
  /** 开始追踪一条单题复盘或评分请求。 */
  start: (input: { mode: ReplayInteractionMode; cardId: string }) => void;
  /** 记录一个阶段及其纯数字规模。 */
  mark: (stage: string, metrics?: Record<string, number>) => void;
  /** 结束追踪，并将脱敏性能时间线写入开发调试文件。 */
  finish: (outcome: 'settled' | 'rejected') => Promise<void>;
  /** 等待结果状态提交和一帧绘制后再结束追踪。 */
  finishAfterPaint: (outcome: 'settled' | 'rejected') => Promise<void>;
};

type CreateReplayPerformanceDiagnosticInput = {
  /** 仅由显式环境变量启用，避免正常运行写入诊断文件。 */
  enabled: boolean;
  /** 单调时间来源，测试中可注入稳定时钟。 */
  now?: () => number;
  /** 由 preload 暴露的开发文件写入器。 */
  writeFile?: (payload: unknown) => Promise<void>;
  /** 动画帧调度器；测试可注入，运行时默认使用浏览器动画帧。 */
  scheduleFrame?: (callback: () => void) => () => void;
};

/**
 * 创建单题复盘性能诊断器。
 * 该对象仅保存当前一次任务，下一次 start 会替换前一次未完成任务。
 */
export const createReplayPerformanceDiagnostic = (
  input: CreateReplayPerformanceDiagnosticInput
): ReplayPerformanceDiagnostic => {
  const now = input.now ?? (() => performance.now());
  const scheduleFrame =
    input.scheduleFrame ??
    ((callback: () => void) => {
      const frameId = window.requestAnimationFrame(callback);
      return () => window.cancelAnimationFrame(frameId);
    });
  let active: ReplayPerformanceDiagnosticState | undefined;

  const waitForFrame = (): Promise<void> =>
    new Promise(resolve => {
      scheduleFrame(resolve);
    });

  const mark = (stage: string, metrics?: Record<string, number>): void => {
    if (!input.enabled || !active) return;
    active.timeline.push({
      stage,
      elapsedMs: Math.round(now() - active.startedAt),
      ...(metrics ? { metrics } : {}),
    });
  };

  const finish = async (outcome: 'settled' | 'rejected'): Promise<void> => {
    if (!input.enabled || !active) return;
    const completed = active;
    active = undefined;
    const totalElapsedMs = Math.round(now() - completed.startedAt);
    await input.writeFile?.({
      diagnosticType: 'replay_single_review_performance',
      mode: completed.mode,
      cardId: completed.cardId,
      outcome,
      totalElapsedMs,
      timeline: completed.timeline,
    });
  };

  return {
    start: value => {
      if (!input.enabled) return;
      active = {
        ...value,
        startedAt: now(),
        timeline: [],
      };
      mark('single_review_started');
    },
    mark,
    finish,
    finishAfterPaint: async outcome => {
      if (!input.enabled || !active) return;
      // 第一帧让 React 提交已排队的状态，第二帧覆盖提交后的浏览器绘制。
      await waitForFrame();
      await waitForFrame();
      await finish(outcome);
    },
  };
};
