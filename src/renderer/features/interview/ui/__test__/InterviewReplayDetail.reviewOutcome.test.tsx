// @vitest-environment jsdom
// 受控整轮结果弹框：reviewOutcome prop 三态合同——undefined 保持内部自动行为、
// null 抑制（帧驱动渲染下 generating→ready 不再弹永不关闭的结果框）、
// 'ready' 强制显示成功结果框（供宣传片确定性展示后再点击关闭）。
import { act, type ComponentProps } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { InterviewReplayDetail } from '../InterviewReplayDetail';
import {
  baseViewState,
  createMockSession,
  setupInterviewReplayDetailTestLifecycle,
} from './interviewReplayDetailTestUtils';

setupInterviewReplayDetailTestLifecycle();

type DetailProps = ComponentProps<typeof InterviewReplayDetail>;

const buildProps = (overrides: Partial<DetailProps>): DetailProps => ({
  session: createMockSession('review-outcome'),
  showOverlayWhenEmpty: false,
  overlayViewState: baseViewState,
  isAlwaysOnTop: false,
  cardQuery: '',
  onCardQueryChange: () => {},
  onOverlayAction: () => {},
  onUpdateSession: () => {},
  onGenerateSessionReview: () => {},
  ...overrides,
});

/** 同一 root 上多次渲染，复现 generating→ready 状态转换。 */
const mountDetail = () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const render = (props: DetailProps) => {
    act(() => {
      root.render(
        <MemoryRouter>
          <InterviewReplayDetail {...props} />
        </MemoryRouter>
      );
    });
  };
  const unmount = () => {
    act(() => {
      root.unmount();
    });
    container.remove();
  };
  return { render, unmount };
};

const outcomeOverlay = () =>
  document.body.querySelector('[data-session-review-progress-overlay]');

describe('InterviewReplayDetail controlled review outcome', () => {
  it('suppresses the outcome dialog across generating→ready when null', () => {
    const { render, unmount } = mountDetail();
    render(
      buildProps({
        reviewStatus: 'generating',
        reviewProgress: { phase: 'generating_session', completed: 3, total: 3 },
        reviewOutcome: null,
      })
    );
    render(buildProps({ reviewStatus: 'ready', reviewOutcome: null }));

    expect(outcomeOverlay()).toBeNull();
    unmount();
  });

  it('force-shows the ready outcome dialog when set to ready', () => {
    const { render, unmount } = mountDetail();
    render(buildProps({ reviewStatus: 'ready', reviewOutcome: 'ready' }));

    const overlay = outcomeOverlay();
    expect(overlay).not.toBeNull();
    // 成功结果框带关闭按钮（宣传片 dismiss 动作的点击锚点）。
    expect(
      overlay?.querySelector('[data-session-review-close]')
    ).not.toBeNull();
    unmount();
  });

  it('keeps the internal transition-driven dialog when undefined', () => {
    const { render, unmount } = mountDetail();
    render(
      buildProps({
        reviewStatus: 'generating',
        reviewProgress: { phase: 'generating_session', completed: 3, total: 3 },
      })
    );
    render(buildProps({ reviewStatus: 'ready' }));

    expect(outcomeOverlay()).not.toBeNull();
    unmount();
  });
});
