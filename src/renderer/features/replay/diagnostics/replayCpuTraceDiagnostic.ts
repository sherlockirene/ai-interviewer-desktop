// 单题复盘 CPU Trace 协调器：用静态 User Timing 关联请求、提交与绘制。

import type {
  ReplayCpuTraceStartResult,
  ReplayCpuTraceStopResult,
} from 'shared/dev/replayCpuTrace';

/** renderer CPU Trace 协调器创建参数。 */
type CreateReplayCpuTraceDiagnosticInput = {
  /** 是否由开发态 preload 显式启用。 */
  enabled: boolean;
  /** 请求主进程启动当前 Electron renderer Trace。 */
  startTrace?: () => Promise<ReplayCpuTraceStartResult>;
  /** 请求主进程停止 Trace 并落盘。 */
  stopTrace?: () => Promise<ReplayCpuTraceStopResult>;
  /** 浏览器 User Timing 标记适配器。 */
  mark?: (name: string) => void;
  /** 动画帧调度器，用于等待 React 提交后的实际绘制。 */
  scheduleFrame?: (callback: () => void) => void;
};

/** 一次单题复盘允许写入 Trace 的固定阶段。 */
type ReplayCpuTraceStage =
  | 'started'
  | 'generating_committed'
  | 'result_received'
  | 'result_committed'
  | 'finished';

const toMarkName = (stage: ReplayCpuTraceStage): string =>
  `replay.review.${stage}`;

/** 创建失败隔离的 renderer CPU Trace 协调器。 */
export const createReplayCpuTraceDiagnostic = (
  input: CreateReplayCpuTraceDiagnosticInput
) => {
  const mark = input.mark ?? (name => performance.mark(name));
  const scheduleFrame =
    input.scheduleFrame ?? (callback => window.requestAnimationFrame(callback));
  let active = false;
  let starting = false;
  const markedStages = new Set<ReplayCpuTraceStage>();

  const markStage = (stage: ReplayCpuTraceStage): void => {
    if (!active || markedStages.has(stage)) return;
    markedStages.add(stage);
    mark(toMarkName(stage));
  };

  const waitForFrame = (): Promise<void> =>
    new Promise(resolve => scheduleFrame(resolve));

  return {
    /** 在业务请求前启动 Trace；诊断失败绝不阻断业务请求。 */
    start: async (): Promise<void> => {
      if (!input.enabled || active || starting || !input.startTrace) return;
      starting = true;
      try {
        const result = await input.startTrace();
        active = result.started;
        markedStages.clear();
        markStage('started');
      } catch {
        active = false;
      } finally {
        starting = false;
      }
    },
    /** 标记生成态已经提交到 React。 */
    markGeneratingCommitted: () => markStage('generating_committed'),
    /** 标记 AI 请求已经返回或抛错。 */
    markResultReceived: () => markStage('result_received'),
    /** 标记最终结果态已经提交到 React。 */
    markResultCommitted: () => markStage('result_committed'),
    /** 等待两帧绘制后停止 Trace；诊断失败不影响业务结果。 */
    finishAfterPaint: async (): Promise<void> => {
      if (!active) return;
      await waitForFrame();
      await waitForFrame();
      markStage('finished');
      active = false;
      try {
        await input.stopTrace?.();
      } catch {
        // 开发诊断失败必须与复盘业务完全隔离。
      }
    },
  };
};
