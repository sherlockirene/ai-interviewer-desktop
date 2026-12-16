// E02 Baseline 9 态定格：每个 stateId 都由真实产品壳与组件渲染出关键锚点，
// 无定时器、无交互，供视频帧驱动。断言只认真实组件既有的 data-* 锚点。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { ReviewPlanWorkspaceBaseline } from '../ReviewPlanWorkspaceBaseline';
import {
  REVIEW_PLAN_WORKSPACE_STATES,
  type ReviewPlanWorkspaceState,
} from '../reviewPlanWorkspaceStates';
import { PRACTICE_STT_TRANSCRIPT_STEPS } from '../fixtures';

const roots: ReturnType<typeof createRoot>[] = [];

/** 把指定状态的 Baseline 渲染进独立容器，返回该容器。 */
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

describe('ReviewPlanWorkspaceBaseline', () => {
  it('覆盖状态清单声明的全部 12 个状态且新态顺序正确', () => {
    expect(REVIEW_PLAN_WORKSPACE_STATES).toHaveLength(12);
    const progressIndex = REVIEW_PLAN_WORKSPACE_STATES.indexOf(
      'practice-progress'
    );
    const finalIndex = REVIEW_PLAN_WORKSPACE_STATES.indexOf('practice-final');
    expect(progressIndex).toBeGreaterThan(
      REVIEW_PLAN_WORKSPACE_STATES.indexOf('practice-history')
    );
    expect(finalIndex).toBeGreaterThan(progressIndex);
    expect(finalIndex).toBeLessThan(
      REVIEW_PLAN_WORKSPACE_STATES.indexOf('overview-updated')
    );
  });

  it('directions 定格用真实主屏壳承载复盘页（整程全貌 + 侧栏 + 底部通道）', () => {
    const container = render('directions');
    // 硬性规则：宣传片必须以整个程序全貌开场，而非孤立的复盘卡片。
    expect(
      container.querySelector('[data-testid="main-screen-shell"]')
    ).toBeTruthy();
    expect(
      container.querySelector('[data-testid="main-shell-pending-lane"]')
    ).toBeTruthy();
    // 方向建议不再孤立展示，而是浮现在真实复盘报告下方。
    expect(
      container.querySelector('[data-replay-card-review-section]')
    ).toBeTruthy();
    expect(
      container.querySelector('[data-replay-session-review-section]')
    ).toBeTruthy();
    expect(
      container.querySelector('[data-review-direction-section]')
    ).toBeTruthy();
  });

  it('destination 定格在整程全貌之上叠加创建计划对话框', () => {
    const container = render('destination');
    expect(
      container.querySelector('[data-testid="main-screen-shell"]')
    ).toBeTruthy();
    // Modal mountScope="window" 会 createPortal 到 document.body。
    expect(
      document.body.querySelector('[data-plan-destination-dialog]')
    ).toBeTruthy();
    // 真实创建计划页会列出哪些卡进入计划（可增删）与天数 / 强度等训练设置。
    expect(
      document.body.querySelector('[data-plan-card-selection]')
    ).toBeTruthy();
    expect(
      document.body.querySelector('[data-plan-training-settings]')
    ).toBeTruthy();
  });

  it('generating 定格在整程全貌之上展示生成遮罩且业务阶段为 generating', () => {
    const container = render('generating');
    expect(
      container.querySelector('[data-testid="main-screen-shell"]')
    ).toBeTruthy();
    const overlay = document.body.querySelector(
      '[data-review-plan-generation-overlay]'
    );
    expect(overlay).toBeTruthy();
    expect(overlay?.getAttribute('data-review-plan-generation-status')).toBe(
      'generating'
    );
  });

  it('overview-initial 定格用工作区壳组装侧栏计划库与总览', () => {
    const container = render('overview-initial');
    expect(container.querySelector('[data-review-plan-workspace]')).toBeTruthy();
    expect(container.querySelector('[data-review-workspace-sidebar]')).toBeTruthy();
    expect(container.querySelector('[data-review-plan-overview]')).toBeTruthy();
    expect(
      container.querySelector('[data-overview-section="today-schedule"]')
    ).toBeTruthy();
  });

  it('practice-answering 定格在复习页壳内展示练习卡且尚未揭晓', () => {
    const container = render('practice-answering');
    expect(container.querySelector('[data-review-practice-page]')).toBeTruthy();
    expect(container.querySelector('[data-practice-card]')).toBeTruthy();
    expect(container.querySelector('[data-growth-overview]')).toBeNull();
    // 定格帧为语音采集开始前：按钮是「开始实时转写」，转写区未出现；
    // 点击后的捕获态由舞台 beforeMeasure 帧驱动。
    expect(
      container.querySelector('[data-toggle-practice-capture]')?.textContent
    ).toContain('开始实时转写');
    expect(
      container.querySelector('[data-practice-partial-transcript]')
    ).toBeNull();
  });

  it('practice-revealed 定格在练习卡上方展示成长概览', () => {
    const container = render('practice-revealed');
    expect(container.querySelector('[data-card-growth-detail]')).toBeTruthy();
    expect(container.querySelector('[data-growth-overview]')).toBeTruthy();
  });

  it('practice-history 定格保持成长概览用于历史对比', () => {
    const container = render('practice-history');
    expect(container.querySelector('[data-card-growth-detail]')).toBeTruthy();
    expect(container.querySelector('[data-growth-overview]')).toBeTruthy();
  });

  it('practice-history 定格展示上次复习的可播放音频证据', () => {
    const container = render('practice-history');
    expect(
      container.querySelector(
        '[data-audio-binding-slot="candidateAnswerSource"]'
      )
    ).toBeTruthy();
  });

  it('STT 模拟作答文本精简，仅展示功能不铺长文', () => {
    const lastStep =
      PRACTICE_STT_TRANSCRIPT_STEPS[PRACTICE_STT_TRANSCRIPT_STEPS.length - 1];
    expect(lastStep.answerText.length).toBeLessThanOrEqual(24);
    expect(lastStep.answerText).toBe('先更新数据库再删缓存，失败重试。');
    for (const step of PRACTICE_STT_TRANSCRIPT_STEPS) {
      expect(step.partialTranscript.length).toBeLessThanOrEqual(16);
    }
  });

  it('practice-rated 定格展示带评级的练习卡', () => {
    const container = render('practice-rated');
    expect(container.querySelector('[data-practice-card]')).toBeTruthy();
  });

  it('practice-progress 定格在复习页壳展示过程卡（题号 2/5）', () => {
    const container = render('practice-progress');
    expect(container.querySelector('[data-review-practice-page]')).toBeTruthy();
    expect(container.querySelector('[data-practice-card]')).toBeTruthy();
    expect(
      container.querySelector('[data-review-practice-titlebar]')?.textContent
    ).toContain('2 / 5');
  });

  it('practice-final 定格最后一张卡（题号 5/5）', () => {
    const container = render('practice-final');
    expect(container.querySelector('[data-review-practice-page]')).toBeTruthy();
    expect(container.querySelector('[data-practice-card]')).toBeTruthy();
    expect(
      container.querySelector('[data-review-practice-titlebar]')?.textContent
    ).toContain('5 / 5');
  });

  it('overview-updated 与 overview-initial 呈现不同的今日队列数据', () => {
    const initial = render('overview-initial');
    const updated = render('overview-updated');
    const initialSchedule = initial
      .querySelector('[data-overview-section="today-schedule"]')
      ?.textContent?.trim();
    const updatedSchedule = updated
      .querySelector('[data-overview-section="today-schedule"]')
      ?.textContent?.trim();
    expect(updated.querySelector('[data-review-plan-overview]')).toBeTruthy();
    expect(initialSchedule).toBeTruthy();
    expect(updatedSchedule).toBeTruthy();
    expect(updatedSchedule).not.toBe(initialSchedule);
  });
});
