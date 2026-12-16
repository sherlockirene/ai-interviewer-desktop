import { PRODUCT_TOUR_TARGETS } from './productTourTargets';
// 中文：按可见交互顺序演示产品路径，避免故事步骤直接改路由或滚动位置。
import {
  type StageGuideCursorState,
  clickWithStageGuide,
} from './stageInteraction';
import { scrollStageTarget } from './stageScroll';
import type { StageStep } from './stageTimeline';

export const stageGuideTargetSelectors: Record<StageStep, string> = {
  overview: PRODUCT_TOUR_TARGETS.sessionReview,
  evidence: PRODUCT_TOUR_TARGETS.singleCardReview,
  practice: PRODUCT_TOUR_TARGETS.todaySchedule,
};

/** 等待真实 DOM 就绪，取消时清除观察器和超时，不修改产品状态。 */
export function findStageTarget(
  selector: string,
  signal: AbortSignal
): Promise<HTMLElement> {
  return new Promise((resolve, reject) => {
    const finish = (element?: HTMLElement) => {
      observer.disconnect();
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      if (element) resolve(element);
      else reject(new Error('stage_target_unavailable'));
    };
    const check = () => {
      if (signal.aborted) return finish();
      const element = document.querySelector<HTMLElement>(selector);
      if (element && element.getBoundingClientRect().width > 0) finish(element);
    };
    const abort = () => finish();
    const observer = new MutationObserver(check);
    const timer = setTimeout(() => finish(), 12000);
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
    });
    signal.addEventListener('abort', abort, { once: true });
    check();
  });
}

interface ProductStageGuideOptions {
  signal: AbortSignal;
  runId: number;
  step: StageStep;
  setGuideCursor: (value: StageGuideCursorState) => void;
  sampleSessionSelected: { current: boolean };
  progress: (runId: number, step: StageStep, caption: string) => void;
}

async function click(
  element: HTMLElement,
  options: ProductStageGuideOptions,
  caption: string
) {
  const reducedMotion =
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  options.progress(options.runId, options.step, caption);
  return clickWithStageGuide(
    element,
    options.signal,
    options.setGuideCursor,
    reducedMotion ? { travel: 0, press: 0, settle: 0 } : undefined
  );
}

async function selectInterview(
  options: ProductStageGuideOptions
): Promise<boolean> {
  const { signal, sampleSessionSelected } = options;
  const returnButton = document.querySelector<HTMLButtonElement>(
    PRODUCT_TOUR_TARGETS.returnToInterview
  );
  if (returnButton) {
    const returned = await click(returnButton, options, '正在返回面试主页…');
    if (!returned) return false;
    sampleSessionSelected.current = false;
    await findStageTarget(PRODUCT_TOUR_TARGETS.sessionList, signal);
  }
  await findStageTarget(PRODUCT_TOUR_TARGETS.sessionList, signal);
  if (sampleSessionSelected.current) return true;
  const session = await findStageTarget(
    PRODUCT_TOUR_TARGETS.sampleSession,
    signal
  );
  if (signal.aborted) return false;
  const selected = await click(session, options, '正在打开示例面试…');
  if (selected) sampleSessionSelected.current = true;
  return selected;
}

async function collapseQuickControls(
  options: ProductStageGuideOptions
): Promise<boolean> {
  // 中文：新版顶部工具栏不可折叠；仅在旧式快捷控制已渲染时执行收起。
  const controls = document.querySelector<HTMLElement>(
    PRODUCT_TOUR_TARGETS.quickControls
  );
  if (!controls) return true;
  if (controls.dataset.collapsed === 'true') return true;
  const toggle = controls.querySelector<HTMLButtonElement>(
    PRODUCT_TOUR_TARGETS.quickControlsToggle
  );
  if (!toggle) return true;
  return click(toggle, options, '正在收起快捷控制…');
}

/** 用可见鼠标点击、缓动滚动和真实产品入口到达单个演示章节。 */
export async function runProductStageGuide(
  options: ProductStageGuideOptions
): Promise<HTMLElement | undefined> {
  const { signal, runId, step, progress } = options;
  const selected = await selectInterview(options);
  if (!selected || signal.aborted) return;
  const controlsCollapsed = await collapseQuickControls(options);
  if (!controlsCollapsed || signal.aborted) return;

  if (step === 'practice') {
    const reviewPlanEntry = await findStageTarget(
      PRODUCT_TOUR_TARGETS.reviewPlanEntry,
      signal
    );
    const opened = await click(reviewPlanEntry, options, '正在打开复习计划…');
    if (!opened || signal.aborted) return;
    await findStageTarget('[data-review-workspace-main]', signal);
    const reminderDismiss = document.querySelector<HTMLButtonElement>(
      PRODUCT_TOUR_TARGETS.dismissReviewReminder
    );
    if (reminderDismiss) {
      const dismissed = await click(reminderDismiss, options, '正在收起提醒…');
      if (!dismissed || signal.aborted) return;
    }
  }

  const target = await findStageTarget(stageGuideTargetSelectors[step], signal);
  if (signal.aborted) return;
  progress(
    runId,
    step,
    step === 'practice'
      ? '正在展示今日安排…'
      : step === 'evidence'
        ? '正在展示单题诊断…'
        : '正在展示整轮复盘…'
  );
  const reducedMotion =
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  await scrollStageTarget(target, signal, reducedMotion ? 0 : undefined);
  if (signal.aborted) return;
  // 复盘与诊断区域负责阅读，不是可点击控件；真正的操作已发生在上游入口。
  return target;
}

/** 完成三幕后通过软件内的返回入口回到主工作区，交还完整可操作界面。 */
export async function finishProductStageGuide(
  options: ProductStageGuideOptions
): Promise<boolean> {
  const { signal, sampleSessionSelected } = options;
  const returnButton = await findStageTarget(
    PRODUCT_TOUR_TARGETS.returnToInterview,
    signal
  );
  if (signal.aborted) return false;
  const returned = await click(returnButton, options, '正在返回面试主页…');
  if (!returned || signal.aborted) return false;
  sampleSessionSelected.current = false;
  await findStageTarget(PRODUCT_TOUR_TARGETS.sessionList, signal);
  return !signal.aborted;
}
