// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InterviewEmptyGuide } from '../InterviewEmptyGuide';

const mountedRoots: Array<ReturnType<typeof createRoot>> = [];

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
});

describe('InterviewEmptyGuide', () => {
  it('does not show an ambiguous hard-coded shortcut beside both entry buttons', () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    mountedRoots.push(root);
    act(() => root.render(<InterviewEmptyGuide onCreateMockSession={() => {}} />));
    expect(container.textContent).not.toContain('⌘+N');
  });
  it('renders soul-orb guide without legacy aurora layers', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(<InterviewEmptyGuide />);
    });

    const guide = container.querySelector(
      '[data-testid="interview-empty-guide"]'
    ) as HTMLElement | null;
    expect(guide).not.toBeNull();
    expect(guide?.getAttribute('data-style-mode')).toBe('soul-orb');
    expect(guide?.className).not.toContain('app-drag');
    expect(guide?.className).not.toContain('ring-1');
    expect(guide?.className).not.toContain('bg-[var(--ui-surface-card)]');
    expect(guide?.className).toContain('lg:mx-4');
    expect(guide?.className).not.toContain('w-full');
    expect(container.querySelector('.empty-guide-soul-core')).not.toBeNull();
    expect(
      container.querySelector('.empty-guide-soul-membrane')
    ).not.toBeNull();
    expect(container.querySelector('.empty-guide-soul-field')).not.toBeNull();
    expect(
      container.querySelector('.empty-guide-soul-field-scatter')
    ).not.toBeNull();
    expect(
      container.querySelector('.empty-guide-soul-turbulence')
    ).not.toBeNull();
    expect(
      container.querySelector('.empty-guide-soul-orbit-ring-a')
    ).not.toBeNull();
    expect(
      container.querySelector('.empty-guide-soul-orbit-ring-b')
    ).not.toBeNull();
    expect(
      container.querySelector('.empty-guide-soul-particles')
    ).not.toBeNull();
    expect(container.querySelector('.empty-guide-soul-scan')).toBeNull();
    expect(
      container.querySelector('.empty-guide-aurora-ribbon')
    ).toBeNull();
    expect(
      container.querySelector('.empty-guide-core-glow')
    ).toBeNull();
    expect(
      container.querySelector('.empty-guide-aurora-wave')
    ).toBeNull();
    expect(
      container.querySelector('[data-testid^="empty-guide-style-"]')
    ).toBeNull();
    expect(
      container.querySelector('[data-testid="empty-guide-bottom-glow"]')
    ).toBeNull();
  });

  it('calls onCreateSession when CTA button is clicked', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);
    const onCreateSession = vi.fn();

    act(() => {
      root.render(<InterviewEmptyGuide onCreateSession={onCreateSession} />);
    });

    const button = container.querySelector(
      '[data-testid="empty-guide-new-interview"]'
    ) as HTMLButtonElement | null;
    expect(button).not.toBeNull();

    act(() => {
      button!.click();
    });

    expect(onCreateSession).toHaveBeenCalledTimes(1);
  });
});

it('分别触发实时面试与模拟面试入口', () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mountedRoots.push(root);
  const onCreateSession = vi.fn();
  const onCreateMockSession = vi.fn();
  act(() => root.render(<InterviewEmptyGuide onCreateSession={onCreateSession} onCreateMockSession={onCreateMockSession} />));
  const button = container.querySelector('[data-testid="empty-guide-mock-interview"]') as HTMLButtonElement;
  expect(button).not.toBeNull();
  act(() => button.click());
  expect(onCreateMockSession).toHaveBeenCalledOnce();
  expect(onCreateSession).not.toHaveBeenCalled();
});
