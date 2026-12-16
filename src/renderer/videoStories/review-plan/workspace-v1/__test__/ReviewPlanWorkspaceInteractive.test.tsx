// @vitest-environment jsdom
// 验证 Interactive 原型：顶部阶段按钮齐全、可定格前/后总览对照，且真实组件回调能
// 驱动「选方向 → 确认 → 总览 → 开始复习 → 揭晓 → 返回总览」的完整主链路。
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PRACTICE_STT_TRANSCRIPT_STEPS,
  PRACTICE_STT_STEP_INTERVAL_MS,
} from '../fixtures';
import { REVIEW_PLAN_WORKSPACE_STATES } from '../reviewPlanWorkspaceStates';
import { ReviewPlanWorkspaceInteractive } from '../ReviewPlanWorkspaceInteractive';

let container: HTMLDivElement;
let root: Root;

const mount = () => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root.render(<ReviewPlanWorkspaceInteractive />);
  });
};

const click = (element: Element | null) => {
  if (!element) {
    throw new Error('目标锚点不存在，无法点击');
  }
  act(() => {
    element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
};

const inRoot = (selector: string) => container.querySelector(selector);
const inBody = (selector: string) => document.body.querySelector(selector);

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('ReviewPlanWorkspaceInteractive', () => {
  it('顶部提供与状态清单等量的阶段跳转按钮', () => {
    mount();
    expect(container.querySelectorAll('[data-workspace-stage]')).toHaveLength(
      REVIEW_PLAN_WORKSPACE_STATES.length
    );
  });

  it('阶段导航含过程/最后一张两个新态并可跳转渲染', () => {
    mount();
    const progressBtn = inRoot('[data-workspace-stage="practice-progress"]');
    const finalBtn = inRoot('[data-workspace-stage="practice-final"]');
    expect(progressBtn).toBeTruthy();
    expect(finalBtn).toBeTruthy();
    click(progressBtn);
    expect(inRoot('[data-review-practice-page]')).toBeTruthy();
    click(finalBtn);
    expect(inRoot('[data-review-practice-page]')).toBeTruthy();
  });

  it('阶段按钮可定格前/后总览，今日队列文案随之变化', () => {
    mount();
    const jump = (stateId: string) =>
      click(inRoot(`[data-workspace-stage="${stateId}"]`));

    jump('overview-initial');
    const before =
      inRoot('[data-overview-section="today-schedule"]')?.textContent ?? '';
    jump('overview-updated');
    const after =
      inRoot('[data-overview-section="today-schedule"]')?.textContent ?? '';

    expect(before).not.toBe('');
    expect(after).not.toBe(before);
  });

  it('阶段导航条层级高于生成遮罩，避免按钮被挡住', () => {
    mount();
    const nav = container.querySelector(
      '[aria-label="复习旅程阶段导航"]'
    ) as HTMLElement | null;
    // 生成遮罩通过 portal 固定在 z-50，阶段导航必须自建更高层级才能继续点击。
    expect(nav?.className).toContain('z-[60]');
  });

  it('首页 directions 以整个程序全貌开场（真实主屏壳 + 侧栏 + 底部通道）', () => {
    mount();
    expect(inRoot('[data-testid="main-screen-shell"]')).toBeTruthy();
    expect(inRoot('[data-testid="main-shell-pending-lane"]')).toBeTruthy();
    expect(inRoot('[data-replay-session-review-section]')).toBeTruthy();
    expect(inRoot('[data-review-direction-section]')).toBeTruthy();
  });

  it('真实回调驱动主链路：选方向→确认→生成→总览→开始复习→揭晓→返回总览', () => {
    mount();

    click(inRoot('[data-select-review-direction="direction-cache-consistency"]'));
    expect(inBody('[data-plan-destination-dialog]')).toBeTruthy();
    // 创建计划对话框展示被选卡片与训练设置，符合真实页面。
    expect(inBody('[data-plan-card-selection]')).toBeTruthy();
    expect(inBody('[data-plan-training-settings]')).toBeTruthy();

    // 确认后先进入生成中间态，而非直接跳到总览。
    click(inBody('[data-confirm-plan-destination]'));
    expect(inBody('[data-review-plan-generation-overlay]')).toBeTruthy();
    expect(inRoot('[data-review-plan-workspace]')).toBeNull();

    // 借阶段导航推进到总览（遮罩不再挡住按钮）。
    click(inRoot('[data-workspace-stage="overview-initial"]'));
    expect(inRoot('[data-review-plan-workspace]')).toBeTruthy();
    expect(inRoot('[data-review-plan-overview]')).toBeTruthy();

    click(inRoot('[data-start-plan-review]'));
    expect(inRoot('[data-review-practice-page]')).toBeTruthy();
    expect(inRoot('[data-growth-overview]')).toBeNull();

    click(inRoot('[data-reveal-practice-reference]'));
    expect(inRoot('[data-growth-overview]')).toBeTruthy();

    click(inRoot('[data-return-to-review-overview]'));
    expect(inRoot('[data-review-plan-workspace]')).toBeTruthy();
  });

  it('语音答题态模拟 STT 实时转译：草稿逐步出现并最终落成完整回答', () => {
    vi.useFakeTimers();
    try {
      mount();
      click(inRoot('[data-workspace-stage="practice-answering"]'));

      // 进入答题态即处于实时转写：草稿紧邻地显示在回答正文里。
      const readPartial = () =>
        inRoot('[data-practice-partial-transcript]')?.textContent ?? '';
      const readAnswer = () =>
        inRoot(
          '[data-practice-card] [data-candidate-answer-input]'
        )?.firstChild?.textContent ?? '';
      const firstPartial = readPartial();
      expect(firstPartial).not.toBe('');

      // 推进一步：草稿或已确认文字发生变化，呈现逐步出现效果。
      act(() => {
        vi.advanceTimersByTime(PRACTICE_STT_STEP_INTERVAL_MS);
      });
      expect(readPartial() + readAnswer()).not.toBe(firstPartial);

      // 推进到脚本走完：草稿消失，完整回答落入作答区。
      act(() => {
        vi.advanceTimersByTime(
          PRACTICE_STT_STEP_INTERVAL_MS * PRACTICE_STT_TRANSCRIPT_STEPS.length
        );
      });
      expect(inRoot('[data-practice-partial-transcript]')).toBeNull();
      const lastStep =
        PRACTICE_STT_TRANSCRIPT_STEPS[PRACTICE_STT_TRANSCRIPT_STEPS.length - 1];
      expect(readAnswer().startsWith(lastStep?.answerText ?? '')).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
