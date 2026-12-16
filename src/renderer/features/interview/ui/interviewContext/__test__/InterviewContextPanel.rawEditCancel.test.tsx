// @vitest-environment jsdom
/**
 * Raw Edit Cancel Exit Tests
 *
 * Tests for verifying that cancel button exits raw edit mode properly
 */

import { describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { fireEvent } from '@testing-library/dom';
import { InterviewContextPanel } from '../InterviewContextPanel';

import type { JobDescriptionInfo, ResumeInfo } from 'shared/interview-context/types';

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

describe('Raw Edit Mode Exit', () => {
  it('exits resume raw edit mode when cancel button clicked', async () => {
    const container = createContainer();
    const root = createRoot(container);
    const onCancelResumeRawEdit = vi.fn();

    act(() => {
      root.render(
        <InterviewContextPanel
          resume={{ rawText: '简历内容', extractedInfo: { name: '张三' } } as ResumeInfo}
          isResumeRawEditing={true}
          draftResumeText="简历内容"
          onCancelResumeRawEdit={onCancelResumeRawEdit}
        />
      );
    });

    // Verify we are in raw edit mode (cancel button should be visible)
    const cancelButton = container.querySelector('[data-cancel-resume-raw-edit]');
    expect(cancelButton).toBeTruthy();

    // Click cancel button
    await act(async () => {
      fireEvent.click(cancelButton as Element);
    });

    // Verify onCancelResumeRawEdit was called
    expect(onCancelResumeRawEdit).toHaveBeenCalledTimes(1);

    cleanup(container, root);
  });

  it('exits job raw edit mode when cancel button clicked', async () => {
    const container = createContainer();
    const root = createRoot(container);
    const onCancelJobRawEdit = vi.fn();

    act(() => {
      root.render(
        <InterviewContextPanel
          job={{ rawText: '岗位描述', extractedInfo: { title: '前端' } } as JobDescriptionInfo}
          isJobRawEditing={true}
          draftJobText="岗位描述"
          onCancelJobRawEdit={onCancelJobRawEdit}
        />
      );
    });

    // Verify we are in raw edit mode (cancel button should be visible)
    const cancelButton = container.querySelector('[data-cancel-job-raw-edit]');
    expect(cancelButton).toBeTruthy();

    // Click cancel button
    await act(async () => {
      fireEvent.click(cancelButton as Element);
    });

    // Verify onCancelJobRawEdit was called
    expect(onCancelJobRawEdit).toHaveBeenCalledTimes(1);

    cleanup(container, root);
  });

  it('shows summary view after cancel exits raw edit mode', async () => {
    const container = createContainer();
    const root = createRoot(container);

    const { rerender } = renderWithRerender(root, container, {
      resume: { rawText: '简历内容', extractedInfo: { name: '张三' } } as ResumeInfo,
      isResumeRawEditing: true,
      draftResumeText: '简历内容',
    });

    // In raw edit mode - should show cancel button
    expect(container.querySelector('[data-cancel-resume-raw-edit]')).toBeTruthy();

    // Simulate cancel by setting isResumeRawEditing to false
    rerender({
      resume: { rawText: '简历内容', extractedInfo: { name: '张三' } } as ResumeInfo,
      isResumeRawEditing: false,
      draftResumeText: '简历内容',
    });

    // After cancel - should show summary view (not raw edit)
    expect(container.querySelector('[data-cancel-resume-raw-edit]')).toBeFalsy();
    expect(container.querySelector('[data-entries-container]')).toBeTruthy();

    cleanup(container, root);
  });
});

// Helper function to handle rerender
function renderWithRerender(
  root: ReturnType<typeof createRoot>,
  container: HTMLDivElement,
  props: {
    resume?: ResumeInfo;
    isResumeRawEditing?: boolean;
    draftResumeText?: string;
  }
) {
  const render = (p: typeof props) => {
    act(() => {
      root.render(
        <InterviewContextPanel
          resume={p.resume}
          isResumeRawEditing={p.isResumeRawEditing}
          draftResumeText={p.draftResumeText}
        />
      );
    });
  };

  render(props);

  return {
    rerender: render,
  };
}
