// E02 滚动编排的 DOM 结构锁：宣传片导演层假设「哪个锚点在哪个滚动容器内」，
// 这里逐条锁死这些包含关系，防止产品结构调整后视频滚错容器/锚点悬空。
// 与 tools/promo-video/tests/reviewPlanScroll.test.ts（时序合同）成对。
// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { ReviewPlanWorkspaceBaseline } from '../ReviewPlanWorkspaceBaseline';
import type { ReviewPlanWorkspaceState } from '../reviewPlanWorkspaceStates';

const roots: ReturnType<typeof createRoot>[] = [];

/** 渲染指定状态并返回其容器（Modal 经 Portal 落在 document.body）。 */
const render = (stateId: ReviewPlanWorkspaceState) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() => root.render(<ReviewPlanWorkspaceBaseline stateId={stateId} />));
  return container;
};

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

/** 断言 target 是 scroller 的后代（滚动才能改变其可视位置）。 */
const expectInside = (scroller: Element | null, target: Element | null) => {
  expect(scroller).toBeTruthy();
  expect(target).toBeTruthy();
  expect(scroller?.contains(target as Node)).toBe(true);
};

/** 主仓约定的滚动容器 class 特征（与舞台引擎 inner 模式发现规则一致）。 */
const isScrollable = (element: Element | null) =>
  Boolean(element?.className.includes('overflow-y-auto'));

describe('review plan scroll containers: directions page', () => {
  it('方向卡与其入口按钮位于主屏内容滚动区内（需滚到底部露出）', () => {
    const container = render('directions');
    const scroller = container.querySelector(
      '[data-testid="main-shell-content-scroll"]'
    );
    expect(isScrollable(scroller)).toBe(true);
    expectInside(
      scroller,
      container.querySelector(
        '[data-select-review-direction="direction-cache-consistency"]'
      )
    );
    // 方向区排在复盘报告之后（页面末尾），滚动展示才有意义。
    expectInside(
      scroller,
      container.querySelector('[data-replay-session-review-section]')
    );
  });
});

describe('review plan scroll containers: destination dialog', () => {
  it('待勾选卡片位于弹框卡片列表自己的滚动区内', () => {
    render('destination');
    const selection = document.body.querySelector('[data-plan-card-selection]');
    const target = document.body.querySelector(
      '[data-toggle-plan-card="card-tcp-handshake"]'
    );
    expect(selection).toBeTruthy();
    expect(target).toBeTruthy();
    // 目标卡的最近滚动祖先必须在卡片列表分节内（滚列表而非滚整个弹框）。
    let scroller: Element | null = target?.parentElement ?? null;
    while (scroller && !isScrollable(scroller)) {
      scroller = scroller.parentElement;
    }
    expect(isScrollable(scroller)).toBe(true);
    expect(selection?.contains(scroller as Node)).toBe(true);
  });

  it('确认按钮与卡片列表同处弹框，点击前无需二次滚动弹框主体', () => {
    render('destination');
    const dialog = document.body.querySelector(
      '[data-plan-destination-dialog]'
    );
    expectInside(
      dialog,
      document.body.querySelector('[data-confirm-plan-destination]')
    );
  });
});

describe('review plan scroll containers: overview workspace', () => {
  it.each(['overview-initial', 'overview-updated'] as const)(
    '%s：八分节总览与开始复习入口都在工作区主滚动列内',
    stateId => {
      const container = render(stateId);
      const frame = container.querySelector('[data-review-workspace-frame]');
      const scroller = Array.from(frame?.children ?? []).find(child =>
        isScrollable(child)
      );
      expect(scroller).toBeTruthy();
      expectInside(
        scroller ?? null,
        container.querySelector('[data-overview-section="today-schedule"]')
      );
      expectInside(
        scroller ?? null,
        container.querySelector('[data-overview-section="fsrs-explanation"]')
      );
      // 侧栏计划入口在滚动列之外：主列滚动不影响该点击锚点。
      const openPlan = container.querySelector('[data-open-plan]');
      expect(openPlan).toBeTruthy();
      expect(scroller?.contains(openPlan as Node)).toBe(false);
    }
  );

  it('overview-initial：开始复习按钮在今日队列分节内', () => {
    const container = render('overview-initial');
    expectInside(
      container.querySelector('[data-overview-section="today-schedule"]'),
      container.querySelector('[data-start-plan-review]')
    );
  });

  it('overview：右侧主页面有稳定锚点（镜头 fit 目标）', () => {
    const container = render('overview-initial');
    const main = container.querySelector('[data-review-workspace-main]');
    expect(main).toBeTruthy();
    expect(isScrollable(main)).toBe(true);
  });
});

describe('review plan scroll containers: practice page', () => {
  it('revealed：成长概览、时间轴刻度与评分控件都随页级滚动区滚动', () => {
    const container = render('practice-revealed');
    const scroller = container.querySelector('[data-review-practice-content]');
    expect(isScrollable(scroller)).toBe(true);
    expectInside(scroller, container.querySelector('[data-growth-overview]'));
    expectInside(
      scroller,
      container.querySelector('[data-testid="dock-timeline-marker-0"]')
    );
    expectInside(
      scroller,
      container.querySelector('[data-practice-rating-controls]')
    );
    // 返回按钮在固定页头：不受滚动影响，收尾点击恒可见。
    const back = container.querySelector('[data-return-to-review-overview]');
    expect(back).toBeTruthy();
    expect(scroller?.contains(back as Node)).toBe(false);
  });

  it('rated：评分控件与时间轴刻度仍在场（滚动 plateau 与切历史点击的锚点前提）', () => {
    const container = render('practice-rated');
    expect(
      container.querySelector('[data-practice-rating-controls]')
    ).toBeTruthy();
    expect(
      container.querySelector('[data-testid="dock-timeline-marker-0"]')
    ).toBeTruthy();
  });

  it('history：历史尝试不渲染评分控件（滚动谱必须先回顶再切历史）', () => {
    const container = render('practice-history');
    expect(container.querySelector('[data-practice-rating-controls]')).toBeNull();
  });
});

describe('review plan scroll containers: process and final states', () => {
  it('progress：标题栏题号锚点在固定页头，不随页级滚动区移动', () => {
    const container = render('practice-progress');
    const counter = container.querySelector('[data-review-progress-counter]');
    const scroller = container.querySelector('[data-review-practice-content]');
    expect(counter).toBeTruthy();
    expect(counter?.textContent).toContain('2 / 5');
    expect(isScrollable(scroller)).toBe(true);
    expect(scroller?.contains(counter as Node)).toBe(false);
  });

  it('final：评分控件与提交按钮都在页级滚动区内', () => {
    const container = render('practice-final');
    const scroller = container.querySelector('[data-review-practice-content]');
    expect(isScrollable(scroller)).toBe(true);
    expectInside(
      scroller,
      container.querySelector('[data-practice-rating-controls]')
    );
    expectInside(
      scroller,
      container.querySelector('[data-submit-practice]')
    );
  });

  it('history：上次复习的音频证据在页级滚动区内（可播放）', () => {
    const container = render('practice-history');
    const scroller = container.querySelector('[data-review-practice-content]');
    expect(isScrollable(scroller)).toBe(true);
    expectInside(
      scroller,
      container.querySelector(
        '[data-audio-binding-slot="candidateAnswerSource"]'
      )
    );
  });
});
