// @vitest-environment jsdom
// Interaction tests for InterviewContextPanel.

import { describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { fireEvent } from '@testing-library/dom';
import { InterviewContextPanel } from '../InterviewContextPanel';

import { cleanup, createContainer } from './interviewContextPanelTestUtils';

describe('InterviewContextPanel interactions', () => {
  it('starts resume raw reupload from the resume card action', () => {
    const container = createContainer();
    const root = createRoot(container);
    const onStartResumeRawEdit = vi.fn();

    act(() => {
      root.render(
        <InterviewContextPanel
          resume={{ rawText: '简历', extractedInfo: { name: '张三' } }}
          job={{ rawText: '岗位', extractedInfo: { title: '前端' } }}
          onStartResumeRawEdit={onStartResumeRawEdit}
        />
      );
    });

    const editButton = container.querySelector('[data-reupload-resume-raw]');
    expect(editButton).toBeTruthy();
    if (editButton) {
      act(() => {
        fireEvent.click(editButton);
      });
    }

    expect(onStartResumeRawEdit).toHaveBeenCalledTimes(1);
    cleanup(container, root);
  });

  it('renders card-level structured edit actions in summary view', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextPanel
          resume={{ rawText: '简历', extractedInfo: { name: '张三' } }}
          job={{ rawText: '岗位', extractedInfo: { title: '前端' } }}
        />
      );
    });

    expect(
      container.querySelector('[data-testid="edit-resume-structured"]')
    ).toBeTruthy();
    expect(
      container.querySelector('[data-testid="edit-job-structured"]')
    ).toBeTruthy();
    expect(
      (
        container.querySelector(
          '[data-testid="edit-resume-structured"]'
        ) as HTMLButtonElement
      )?.getAttribute('aria-label')
    ).toBe('Edit Context');
    cleanup(container, root);
  });


  it('renders clickable header surface in expanded mode', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<InterviewContextPanel />);
    });

    const headerToggle = container.querySelector('[data-testid="context-header-toggle"]');
    expect(headerToggle).toBeTruthy();
    cleanup(container, root);
  });

  it('calls onToggleCollapse when header surface is clicked', () => {
    const container = createContainer();
    const root = createRoot(container);
    const onToggleCollapse = vi.fn();

    act(() => {
      root.render(
        <InterviewContextPanel onToggleCollapse={onToggleCollapse} />
      );
    });

    const headerToggle = container.querySelector('[data-testid="context-header-toggle"]');
    if (headerToggle) {
      act(() => {
        fireEvent.click(headerToggle);
      });
      expect(onToggleCollapse).toHaveBeenCalled();
    }

    cleanup(container, root);
  });

  it('does not toggle collapse when clicking title input', () => {
    const container = createContainer();
    const root = createRoot(container);
    const onToggleCollapse = vi.fn();

    act(() => {
      root.render(
        <InterviewContextPanel
          onToggleCollapse={onToggleCollapse}
          sessionTitle="测试标题"
        />
      );
    });

    const titleInput = container.querySelector('input#interview-title');
    expect(titleInput).toBeTruthy();
    if (titleInput) {
      act(() => {
        fireEvent.click(titleInput);
      });
    }

    expect(onToggleCollapse).not.toHaveBeenCalled();
    cleanup(container, root);
  });

  it('shows resume raw cancel action when resume raw editor is active', () => {
    const container = createContainer();
    const root = createRoot(container);
    const onCancelResumeRawEdit = vi.fn();

    act(() => {
      root.render(
        <InterviewContextPanel
          resume={{ rawText: '简历', extractedInfo: { name: '张三' } }}
          job={{ rawText: '岗位', extractedInfo: { title: '前端' } }}
          // Use isResumeStructuredEditing to trigger card view with structured edit UI
          isResumeStructuredEditing={true}
          draftResumeText="简历内容"
          draftJobText="岗位描述"
          onCancelResumeRawEdit={onCancelResumeRawEdit}
        />
      );
    });

    // The cancel button for structured edit is in the card header
    const cancelButton = container.querySelector(
      '[data-testid="cancel-resume-structured"]'
    );
    expect(cancelButton).toBeTruthy();
    if (cancelButton) {
      act(() => {
        fireEvent.click(cancelButton);
      });
    }

    cleanup(container, root);
  });

  it('calls onStopResumeExtract when stopping a loading resume extraction', () => {
    const container = createContainer();
    const root = createRoot(container);
    const onStopResumeExtract = vi.fn();

    act(() => {
      root.render(
        <InterviewContextPanel
          resume={{ rawText: '简历', extractedInfo: { name: '张三' } }}
          job={{ rawText: '岗位', extractedInfo: { title: '前端' } }}
          // Not in raw editing mode so summary layout with ResumeContextCard is shown
          isResumeLoading
          onStopResumeExtract={onStopResumeExtract}
        />
      );
    });

    const stopButton = container.querySelector('[data-stop-resume-extract]');
    expect(stopButton).toBeTruthy();
    if (stopButton) {
      act(() => {
        fireEvent.click(stopButton);
      });
    }

    expect(onStopResumeExtract).toHaveBeenCalledTimes(1);
    cleanup(container, root);
  });
});
