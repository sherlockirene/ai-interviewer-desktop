// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import i18n from 'i18n';
import { SessionReviewProgressOverlay } from '../SessionReviewProgressOverlay';

/** 每个用例创建的 React 根节点，确保 portal 与计时器不会跨用例残留。 */
const mountedRoots: ReturnType<typeof createRoot>[] = [];

const renderOverlay = (
  props: React.ComponentProps<typeof SessionReviewProgressOverlay>
) => {
  const container = document.createElement('div');
  const root = createRoot(container);
  mountedRoots.push(root);
  act(() => {
    root.render(<SessionReviewProgressOverlay {...props} />);
  });
  return { container, root };
};

beforeEach(async () => {
  await i18n.changeLanguage('en');
});

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => root.unmount());
  }
  document.body.replaceChildren();
});

describe('SessionReviewProgressOverlay', () => {
  it('shows card completion progress and exposes a cancellation action', () => {
    const onCancel = vi.fn();
    const { container } = renderOverlay({
      mode: 'interviewee',
      progress: {
        phase: 'reviewing_cards',
        completed: 1,
        total: 3,
        currentCardIndex: 2,
      },
      onCancel,
    });

    const overlay = document.body.querySelector(
      '[data-session-review-progress-overlay]'
    );

    expect(overlay).toBeTruthy();
    expect(container.contains(overlay)).toBe(false);
    expect(
      overlay?.className
    ).toContain('fixed');
    expect(overlay?.className).toContain('bg-[var(--ui-overlay)]');
    expect(overlay?.querySelector('output')?.className).toContain(
      'max-w-[560px]'
    );
    expect(overlay?.querySelector('output')?.className).toContain(
      'bg-[var(--ui-surface-card)]'
    );
    expect(overlay?.textContent).toContain('Card processing');
    expect(overlay?.textContent).toContain('01 / 3');
    expect(
      overlay?.querySelectorAll('[data-session-review-stage]')
    ).toHaveLength(3);
    expect(
      overlay
        ?.querySelector('[data-session-review-stage="transcribing_audio"]')
        ?.getAttribute('data-state')
    ).toBe('completed');
    expect(
      overlay
        ?.querySelector('[data-session-review-stage="reviewing_cards"]')
        ?.getAttribute('data-state')
    ).toBe('active');
    expect(
      overlay
        ?.querySelector('[data-session-review-stage="generating_session"]')
        ?.getAttribute('data-state')
    ).toBe('pending');
    expect(
      overlay?.querySelector('[data-session-review-progress-leading-edge]')
    ).toBeTruthy();
    expect(
      overlay?.querySelector('output')?.getAttribute('aria-live')
    ).toBe('polite');

    act(() => {
      overlay
        ?.querySelector<HTMLButtonElement>('[data-session-review-cancel]')
        ?.click();
    });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('resolves every stage title from the active Chinese locale at render time', async () => {
    await i18n.changeLanguage('zh-CN');
    renderOverlay({
      mode: 'interviewee',
      progress: {
        phase: 'reviewing_cards',
        completed: 1,
        total: 3,
      },
    });

    const stageTrack = document.body.querySelectorAll(
      '[data-session-review-stage]'
    );
    expect(Array.from(stageTrack, stage => stage.textContent)).toEqual([
      '缺失文本补齐',
      '逐卡处理',
      '整轮汇总',
    ]);
    expect(document.body.textContent).not.toContain('Card processing');
  });

  it('uses interviewer wording while aggregating the session', () => {
    const { container } = renderOverlay({
      mode: 'interviewer',
      progress: {
        phase: 'generating_session',
        completed: 3,
        total: 3,
      },
      onCancel: vi.fn(),
    });

    expect(document.body.textContent).toContain('Session summary');
    expect(
      document.body.querySelector('[data-session-review-motion-runner]')
    ).toBeTruthy();
  });

  it('keeps all stages visible without duplicating staged details below', () => {
    renderOverlay({
      mode: 'interviewee',
      progress: {
        phase: 'reviewing_cards',
        completed: 1,
        total: 3,
        currentCardIndex: 2,
      },
      onCancel: vi.fn(),
    });

    expect(
      document.body.querySelectorAll('[data-session-review-stage]')
    ).toHaveLength(3);
    expect(
      document.body.querySelector('[data-session-review-details-toggle]')
    ).toBeNull();
    expect(
      document.body.querySelector('[data-session-review-current-progress]')
    ).toBeTruthy();
  });

  it('shows conditional audio completion as its own active stage', () => {
    renderOverlay({
      mode: 'interviewer',
      progress: {
        phase: 'transcribing_audio',
        completed: 1,
        total: 3,
        currentCardIndex: 2,
      },
      onCancel: vi.fn(),
    });

    expect(document.body.textContent).toContain('Missing text completion');
    expect(document.body.textContent).toContain('01 / 3');
    expect(
      document.body
        .querySelector('[data-session-review-stage="transcribing_audio"]')
        ?.getAttribute('data-state')
    ).toBe('active');
    expect(
      document.body.querySelector('[data-session-review-stage-beats]')
    ).toBeTruthy();
  });

  it('shows a successful ending and lets the user view the result', () => {
    const onClose = vi.fn();
    renderOverlay({
      mode: 'interviewee',
      status: 'ready',
      progress: {
        phase: 'generating_session',
        completed: 3,
        total: 3,
      },
      onClose,
    } as unknown as React.ComponentProps<typeof SessionReviewProgressOverlay>);

    expect(document.body.textContent).toContain('Session review is ready');
    expect(
      document.body.querySelector('[data-session-review-success]')
    ).toBeTruthy();
    for (const stage of document.body.querySelectorAll(
      '[data-session-review-stage]'
    )) {
      expect(stage.getAttribute('data-state')).toBe('completed');
    }
    act(() => {
      document.body
        .querySelector<HTMLButtonElement>('[data-session-review-close]')
        ?.click();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows a failed ending with retry and close actions', () => {
    const onRetry = vi.fn();
    const onClose = vi.fn();
    renderOverlay({
      mode: 'interviewer',
      status: 'error',
      progress: {
        phase: 'generating_session',
        completed: 2,
        total: 3,
      },
      errorMessage: 'Provider temporarily unavailable',
      onRetry,
      onClose,
    } as unknown as React.ComponentProps<typeof SessionReviewProgressOverlay>);

    expect(document.body.textContent).toContain('Session assessment failed');
    expect(document.body.textContent).toContain(
      'Provider temporarily unavailable'
    );
    expect(
      document.body
        .querySelector('[data-session-review-stage="generating_session"]')
        ?.getAttribute('data-state')
    ).toBe('error');
    act(() => {
      document.body
        .querySelector<HTMLButtonElement>('[data-session-review-retry]')
        ?.click();
    });
    expect(onRetry).toHaveBeenCalledTimes(1);
    act(() => {
      document.body
        .querySelector<HTMLButtonElement>('[data-session-review-close]')
        ?.click();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
