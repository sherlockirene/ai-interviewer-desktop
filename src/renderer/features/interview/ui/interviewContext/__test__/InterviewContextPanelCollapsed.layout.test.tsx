// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { fireEvent } from '@testing-library/dom';
import { InterviewContextPanelCollapsed } from '../InterviewContextPanelCollapsed';

describe('InterviewContextPanelCollapsed Layout', () => {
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

  const defaultProps = {
    sessionTitle: 'Test Interview',
    resumeStatus: 'success' as const,
    jobStatus: 'idle' as const,
    hasResumeExtractedInfo: true,
    hasJobExtractedInfo: false,
    hasResumeContent: true,
    hasJobContent: false,
    onToggleCollapse: vi.fn(),
  };

  it('renders collapsed title text badge', () => {
    const container = createContainer();
    const root = createRoot(container);
    act(() => {
      root.render(<InterviewContextPanelCollapsed {...defaultProps} />);
    });

    const title = container.querySelector('[data-testid="collapsed-title"]');
    expect(title).not.toBeNull();
    expect(title?.textContent).toContain('Test Interview');

    cleanup(container, root);
  });

  it('renders unified status chips right after collapsed title', () => {
    const container = createContainer();
    const root = createRoot(container);
    act(() => {
      root.render(<InterviewContextPanelCollapsed {...defaultProps} />);
    });

    const resumeChip = container.querySelector(
      '[data-testid="context-status-chip-resume"]'
    );
    const jobChip = container.querySelector(
      '[data-testid="context-status-chip-job"]'
    );
    expect(resumeChip).not.toBeNull();
    expect(jobChip).not.toBeNull();

    cleanup(container, root);
  });

  it('uses prefix toggle and removes right-side expand affordance', () => {
    const container = createContainer();
    const root = createRoot(container);
    act(() => {
      root.render(<InterviewContextPanelCollapsed {...defaultProps} />);
    });

    expect(container.querySelector('[data-testid="context-prefix-indicator"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="context-prefix-toggle"]')).toBeNull();
    expect(container.querySelector('[data-testid="expand-button"]')).toBeNull();

    cleanup(container, root);
  });

  it('keeps collapsed header non-card surface style with hover affordance', () => {
    const container = createContainer();
    const root = createRoot(container);
    act(() => {
      root.render(<InterviewContextPanelCollapsed {...defaultProps} />);
    });

    const collapsedHeader = container.querySelector(
      '[data-testid="interview-context-panel"]'
    ) as HTMLElement | null;
    expect(collapsedHeader).not.toBeNull();
    expect(collapsedHeader?.className).not.toContain('rounded-xl');
    expect(collapsedHeader?.className).toContain('hover:bg-[var(--ui-neutral-hover)]');
    expect(collapsedHeader?.className).toContain('rounded-lg');

    cleanup(container, root);
  });

  it('does not render Export button in collapsed context header', () => {
    const container = createContainer();
    const root = createRoot(container);
    act(() => {
      root.render(<InterviewContextPanelCollapsed {...defaultProps} />);
    });

    expect(container.textContent).not.toContain('Export');

    cleanup(container, root);
  });

  it('does not render End Interview button in collapsed context header', () => {
    const container = createContainer();
    const root = createRoot(container);
    act(() => {
      root.render(<InterviewContextPanelCollapsed {...defaultProps} />);
    });

    expect(container.textContent).not.toContain('End Interview');

    cleanup(container, root);
  });

  it('calls onToggleCollapse when prefix toggle is clicked', () => {
    const container = createContainer();
    const root = createRoot(container);
    act(() => {
      root.render(<InterviewContextPanelCollapsed {...defaultProps} />);
    });

    const collapsedHeader = container.querySelector(
      '[data-testid="interview-context-panel"]'
    ) as HTMLButtonElement;
    expect(collapsedHeader).not.toBeNull();
    act(() => {
      fireEvent.click(collapsedHeader);
    });
    expect(defaultProps.onToggleCollapse).toHaveBeenCalled();

    cleanup(container, root);
  });
});
