// @vitest-environment jsdom
/**
 * Independent Raw Edit Tests
 *
 * Tests verifying that resume and job raw edit modes are independent
 */

import { describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { fireEvent } from '@testing-library/dom';
import { InterviewContextPanel } from '../InterviewContextPanel';
import type { ResumeInfo, JobDescriptionInfo } from 'shared/interview-context/types';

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

describe('Independent Raw Edit Mode', () => {
  it('entering resume raw edit should not affect job view', () => {
    const container = createContainer();
    const root = createRoot(container);
    const onStartResumeRawEdit = vi.fn();

    act(() => {
      root.render(
        <InterviewContextPanel
          resume={{ rawText: '简历内容', extractedInfo: { name: '张三' } } as ResumeInfo}
          job={{ rawText: '岗位描述', extractedInfo: { title: '前端' } } as JobDescriptionInfo}
          isResumeRawEditing={true}
          isJobRawEditing={false}
          draftResumeText="简历内容"
          draftJobText="岗位描述"
          onStartResumeRawEdit={onStartResumeRawEdit}
        />
      );
    });

    // Resume should be in raw edit mode (showing cancel button)
    const resumeCancelButton = container.querySelector('[data-cancel-resume-raw-edit]');
    expect(resumeCancelButton).toBeTruthy();

    // Job should NOT be in raw edit mode (should show structured view, not cancel button)
    const jobCancelButton = container.querySelector('[data-cancel-job-raw-edit]');
    expect(jobCancelButton).toBeFalsy();

    // Job should show its structured view (data-entries-container for job)
    const jobEntries = container.querySelectorAll('[data-entries-container]');
    // Should have job entries visible (at least one for job)
    expect(jobEntries.length).toBeGreaterThan(0);

    cleanup(container, root);
  });

  it('entering job raw edit should not affect resume view', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextPanel
          resume={{ rawText: '简历内容', extractedInfo: { name: '张三' } } as ResumeInfo}
          job={{ rawText: '岗位描述', extractedInfo: { title: '前端' } } as JobDescriptionInfo}
          isResumeRawEditing={false}
          isJobRawEditing={true}
          draftResumeText="简历内容"
          draftJobText="岗位描述"
        />
      );
    });

    // Resume should NOT be in raw edit mode
    const resumeCancelButton = container.querySelector('[data-cancel-resume-raw-edit]');
    expect(resumeCancelButton).toBeFalsy();

    // Job should be in raw edit mode
    const jobCancelButton = container.querySelector('[data-cancel-job-raw-edit]');
    expect(jobCancelButton).toBeTruthy();

    // Resume should show its structured view
    const resumeEntries = container.querySelectorAll('[data-entries-container]');
    expect(resumeEntries.length).toBeGreaterThan(0);

    cleanup(container, root);
  });

  it('clicking resume reupload should only enter resume raw edit mode', async () => {
    const container = createContainer();
    const root = createRoot(container);
    const onStartResumeRawEdit = vi.fn();

    act(() => {
      root.render(
        <InterviewContextPanel
          resume={{ rawText: '简历内容', extractedInfo: { name: '张三' } } as ResumeInfo}
          job={{ rawText: '岗位描述', extractedInfo: { title: '前端' } } as JobDescriptionInfo}
          draftResumeText="简历内容"
          draftJobText="岗位描述"
          onStartResumeRawEdit={onStartResumeRawEdit}
        />
      );
    });

    // Find and click resume reupload button
    const reuploadButton = container.querySelector('[data-reupload-resume-raw]') as HTMLButtonElement;
    expect(reuploadButton).toBeTruthy();

    await act(async () => {
      fireEvent.click(reuploadButton);
    });

    // Should only call onStartResumeRawEdit, not affect job
    expect(onStartResumeRawEdit).toHaveBeenCalledTimes(1);

    cleanup(container, root);
  });

  it('both sides can be in raw edit mode independently', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextPanel
          resume={{ rawText: '简历内容', extractedInfo: { name: '张三' } } as ResumeInfo}
          job={{ rawText: '岗位描述', extractedInfo: { title: '前端' } } as JobDescriptionInfo}
          isResumeRawEditing={true}
          isJobRawEditing={true}
          draftResumeText="简历内容"
          draftJobText="岗位描述"
        />
      );
    });

    // Both should show cancel buttons
    const resumeCancelButton = container.querySelector('[data-cancel-resume-raw-edit]');
    const jobCancelButton = container.querySelector('[data-cancel-job-raw-edit]');

    expect(resumeCancelButton).toBeTruthy();
    expect(jobCancelButton).toBeTruthy();

    cleanup(container, root);
  });
});
