// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { StatusBadge } from '../StatusBadge';
import type { ExtractionState } from '../interviewContextState';

const createContainer = () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  return container;
};

const cleanup = (container: HTMLDivElement, root: ReturnType<typeof createRoot>) => {
  act(() => {
    root.unmount();
  });
  document.body.removeChild(container);
};

describe('StatusBadge', () => {
  const baseState: ExtractionState = { label: 'extracted', tone: 'success' };

  it('renders resume badge with correct icon in compact mode', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<StatusBadge type="resume" state={baseState} compact />);
    });

    expect(container.querySelector('[data-testid="resume-badge"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="file-text-icon"]')).toBeTruthy();

    cleanup(container, root);
  });

  it('renders job badge with correct icon in compact mode', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<StatusBadge type="job" state={baseState} compact />);
    });

    expect(container.querySelector('[data-testid="job-badge"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="briefcase-icon"]')).toBeTruthy();

    cleanup(container, root);
  });

  it('shows checkmark for extracted state', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<StatusBadge type="resume" state={baseState} compact />);
    });

    expect(container.querySelector('[data-testid="check-icon"]')).toBeTruthy();

    cleanup(container, root);
  });

  it('shows loading spinner for loading state', () => {
    const loadingState: ExtractionState = { label: 'pending', tone: 'neutral' };
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<StatusBadge type="resume" state={loadingState} compact isLoading />);
    });

    expect(container.querySelector('[data-testid="loader-icon"]')).toBeTruthy();

    cleanup(container, root);
  });

  it('shows full text in non-compact mode', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<StatusBadge type="resume" state={baseState} compact={false} />);
    });

    expect(container.textContent).toContain('ResumeExtracted');

    cleanup(container, root);
  });

  it('applies correct color classes for success tone', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<StatusBadge type="resume" state={baseState} compact />);
    });

    const badge = container.querySelector('[data-testid="resume-badge"]');
    expect(badge).toBeTruthy();
    expect(badge?.className).toContain('bg-[var(--ui-status-success-surface)]');
    expect(badge?.className).toContain('text-[var(--ui-status-success)]');

    cleanup(container, root);
  });

  it('applies correct color classes for error tone', () => {
    const errorState: ExtractionState = { label: 'error', tone: 'error' };
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<StatusBadge type="resume" state={errorState} compact />);
    });

    const badge = container.querySelector('[data-testid="resume-badge"]');
    expect(badge).toBeTruthy();
    expect(badge?.className).toContain('bg-[var(--ui-status-error-surface)]');
    expect(badge?.className).toContain('text-[var(--ui-status-error)]');

    cleanup(container, root);
  });
});
