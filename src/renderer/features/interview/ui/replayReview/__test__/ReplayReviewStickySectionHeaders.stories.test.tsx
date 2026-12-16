// @vitest-environment jsdom
// Storybook 回归测试：视觉原型必须直接使用生产复盘区域和生产动作。
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import {
  ReplayReviewStickySectionHeadersErrorStory,
  ReplayReviewStickySectionHeadersStory,
} from '../__storybooks__/ReplayReviewStickySectionHeaders.stories';

/** 中文：正常动作和错误恢复动作必须共同使用的生产按钮样式契约。 */
const REVIEW_ACTION_CLASS_TOKENS = [
  'bg-[var(--ui-action)]',
  'text-[var(--ui-action-foreground)]',
  'border-[var(--ui-selected-border)]',
  'hover:bg-[var(--ui-action-hover)]',
  'hover:border-[var(--ui-border)]',
  'active:bg-[var(--ui-action-pressed)]',
  'active:border-[var(--ui-border)]',
  'focus-visible:ring-[var(--ui-action)]',
  'disabled:bg-[var(--ui-surface-raised)]',
  'disabled:text-[var(--ui-text-subtle)]',
  'disabled:shadow-none',
] as const;

const reviewHierarchyStyles = readFileSync(
  resolve(
    process.cwd(),
    'src/renderer/features/interview/ui/reviewInsights/reviewInsightHierarchy.css'
  ),
  'utf8'
);

/** 中文：断言按钮使用统一生产动作样式。 */
const expectSharedReviewActionClass = (
  button: HTMLButtonElement | null
) => {
  expect(button).not.toBeNull();
  for (const token of REVIEW_ACTION_CLASS_TOKENS) {
    expect(button?.className).toContain(token);
  }
  expect(button?.className).not.toContain('translate');
};

describe('ReplayReviewStickySectionHeadersStory', () => {
  it('标题始终贴齐实际复盘视口顶沿', () => {
    expect(reviewHierarchyStyles).toMatch(
      /section\[data-card-review-card\],[\s\S]*?section\[data-session-review-card\][\s\S]*?overflow:\s*clip/
    );
    expect(reviewHierarchyStyles).toMatch(
      /\[data-testid="main-screen-shell"\]\s+\[data-review-section-header\]\s*\{\s*top:\s*0;/
    );
  });

  it('浅色与深色验收 Story 均继承正式主题作用域', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    for (const mode of ['light', 'dark'] as const) {
      act(() => {
        root.render(<ReplayReviewStickySectionHeadersStory mode={mode} />);
      });

      expect(
        container.querySelector(`[data-ui-theme][data-theme-mode="${mode}"]`)
      ).toBeTruthy();
      const frame = container.querySelector('[data-sticky-review-story]');
      expect(frame?.className).toContain('bg-[var(--background)]');
      expect(frame?.className).toContain('text-[var(--foreground)]');
      expect(frame?.className).not.toContain('bg-zinc-');
    }

    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
  });

  it('renders production review actions in one scroll area without a global session action', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<ReplayReviewStickySectionHeadersStory />);
    });

    const scrollArea = container.querySelector('[data-sticky-review-scroll-area]');
    const headers = container.querySelectorAll('[data-review-section-header]');
    const cardAction = container.querySelector<HTMLButtonElement>(
      '[data-card-review-regenerate]'
    );
    const sessionAction = container.querySelector<HTMLButtonElement>(
      '[data-session-review-regenerate]'
    );

    expect(scrollArea).toBeTruthy();
    const cardSection = container.querySelector('[data-card-review-card]');
    const sessionSection = container.querySelector('[data-session-review-card]');
    expect(cardSection).toBeTruthy();
    expect(sessionSection).toBeTruthy();
    expect(cardSection?.className).toContain(
      'bg-[var(--ui-review-area-single-surface)]'
    );
    expect(cardSection?.className).toContain(
      'border-[var(--ui-review-area-single-border)]'
    );
    expect(sessionSection?.className).toContain(
      'bg-[var(--ui-review-area-session-surface)]'
    );
    expect(sessionSection?.className).toContain(
      'border-[var(--ui-review-area-session-border)]'
    );
    expect(headers).toHaveLength(2);
    for (const [scope, area] of [
      ['card', 'single'],
      ['session', 'session'],
    ] as const) {
      const header = container.querySelector<HTMLElement>(
        `[data-review-section-header][data-review-section-scope="${scope}"]`
      );
      expect(header?.className).toContain(
        `bg-[var(--ui-review-area-${area}-surface)]`
      );
      expect(header?.className).toContain('border-transparent');
      expect(header?.className).toContain('shadow-none');
      expect(header?.className).not.toContain('bg-transparent');
      expect(header?.className).not.toContain('backdrop-blur');
    }
    expect(cardAction).toBeTruthy();
    expect(sessionAction).toBeTruthy();
    expect(
      cardSection?.querySelector('[data-session-review-regenerate]')
    ).toBeNull();
    expect(
      sessionSection?.querySelector('[data-card-review-regenerate]')
    ).toBeNull();
    expect(cardAction?.textContent).toMatch(/重新生成复盘|Regenerate review/);
    expect(sessionAction?.textContent).toMatch(
      /重新生成本轮复盘|Regenerate (this session )?session review/
    );
    expect(
      container.querySelector('[data-session-review-primary-action]')
    ).toBeNull();
    expectSharedReviewActionClass(cardAction);
    expectSharedReviewActionClass(sessionAction);
    expect(
      container.querySelector('[data-sticky-review-header-style]')
    ).toBeNull();

    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
  });

  it('renders production retry and restore buttons for both error scopes', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(<ReplayReviewStickySectionHeadersErrorStory />);
    });

    expect(container.querySelector('[data-card-review-card]')).toBeTruthy();
    expect(container.querySelector('[data-session-review-card]')).toBeTruthy();
    expect(
      container.querySelector(
        '[data-candidate-review-state="error"][data-candidate-review-scope="card"]'
      )
    ).toBeTruthy();
    expect(
      container.querySelector(
        '[data-candidate-review-state="error"][data-candidate-review-scope="session"]'
      )
    ).toBeTruthy();
    const recoveryButtons = container.querySelectorAll<HTMLButtonElement>(
      '[data-review-recovery-retry], [data-review-recovery-restore]'
    );
    expect(recoveryButtons).toHaveLength(4);
    for (const button of recoveryButtons) {
      expectSharedReviewActionClass(button);
    }

    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
  });
});
