// @vitest-environment jsdom
/**
 * InterviewContextPanel Input View Extraction Button Tests
 *
 * Tests for extraction buttons in Input View (when no extracted data)
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { fireEvent } from '@testing-library/dom';
import i18n from 'i18n';
import { InterviewContextPanel } from '../InterviewContextPanel';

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

describe('InterviewContextPanel Input View Extraction Buttons', () => {
  let previousLanguage = 'en';
  beforeEach(async () => { previousLanguage = i18n.language; await i18n.changeLanguage('zh-CN'); });
  afterEach(async () => { await i18n.changeLanguage(previousLanguage); });
  const mockOnSubmitResumeExtract = vi.fn();
  const mockOnSubmitJobExtract = vi.fn();

  it('renders resume extract button in input view when no extracted data', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextPanel
          resume={{ rawText: '简历内容' }}
          onSubmitResumeExtract={mockOnSubmitResumeExtract}
        />
      );
    });

    const resumeButton = container.querySelector('[data-submit-resume-extract]');
    expect(resumeButton).toBeTruthy();
    expect(resumeButton?.textContent).toContain('提取简历');

    cleanup(container, root);
  });

  it('renders job extract button in input view when no extracted data', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextPanel
          job={{ rawText: '岗位描述' }}
          onSubmitJobExtract={mockOnSubmitJobExtract}
        />
      );
    });

    const jobButton = container.querySelector('[data-submit-job-extract]');
    expect(jobButton).toBeTruthy();
    expect(jobButton?.textContent).toContain('提取岗位');

    cleanup(container, root);
  });

  it('renders both extract buttons when only raw text exists', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextPanel
          resume={{ rawText: '简历内容' }}
          job={{ rawText: '岗位描述' }}
          onSubmitResumeExtract={mockOnSubmitResumeExtract}
          onSubmitJobExtract={mockOnSubmitJobExtract}
        />
      );
    });

    const resumeButton = container.querySelector('[data-submit-resume-extract]');
    const jobButton = container.querySelector('[data-submit-job-extract]');

    expect(resumeButton).toBeTruthy();
    expect(jobButton).toBeTruthy();

    cleanup(container, root);
  });

  it('calls onSubmitResumeExtract when resume extract button clicked', async () => {
    const container = createContainer();
    const root = createRoot(container);
    const onSubmitResumeExtract = vi.fn();

    act(() => {
      root.render(
        <InterviewContextPanel
          resume={{ rawText: '简历内容' }}
          draftResumeText="简历内容"
          onSubmitResumeExtract={onSubmitResumeExtract}
        />
      );
    });

    const resumeButton = container.querySelector('[data-submit-resume-extract]') as HTMLButtonElement;
    expect(resumeButton).toBeTruthy();
    expect(resumeButton?.disabled).toBe(false);

    await act(async () => {
      fireEvent.click(resumeButton);
    });

    expect(onSubmitResumeExtract).toHaveBeenCalledTimes(1);

    cleanup(container, root);
  });

  it('calls onSubmitJobExtract when job extract button clicked', async () => {
    const container = createContainer();
    const root = createRoot(container);
    const onSubmitJobExtract = vi.fn();

    act(() => {
      root.render(
        <InterviewContextPanel
          job={{ rawText: '岗位描述' }}
          draftJobText="岗位描述"
          onSubmitJobExtract={onSubmitJobExtract}
        />
      );
    });

    const jobButton = container.querySelector('[data-submit-job-extract]') as HTMLButtonElement;
    expect(jobButton).toBeTruthy();
    expect(jobButton?.disabled).toBe(false);

    await act(async () => {
      fireEvent.click(jobButton);
    });

    expect(onSubmitJobExtract).toHaveBeenCalledTimes(1);

    cleanup(container, root);
  });

  it('disables resume extract button when no resume content', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextPanel
          resume={{ rawText: '' }}
          draftResumeText=""
          onSubmitResumeExtract={mockOnSubmitResumeExtract}
        />
      );
    });

    const resumeButton = container.querySelector('[data-submit-resume-extract]') as HTMLButtonElement;
    expect(resumeButton).toBeTruthy();
    expect(resumeButton?.disabled).toBe(true);

    cleanup(container, root);
  });

  it('disables job extract button when no job content', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextPanel
          job={{ rawText: '' }}
          draftJobText=""
          onSubmitJobExtract={mockOnSubmitJobExtract}
        />
      );
    });

    const jobButton = container.querySelector('[data-submit-job-extract]') as HTMLButtonElement;
    expect(jobButton).toBeTruthy();
    expect(jobButton?.disabled).toBe(true);

    cleanup(container, root);
  });

  it('shows loading state for resume extraction', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextPanel
          resume={{ rawText: '简历内容' }}
          draftResumeText="简历内容"
          isResumeLoading={true}
          onSubmitResumeExtract={mockOnSubmitResumeExtract}
        />
      );
    });

    // When loading, showSummary is true and summary layout is displayed
    // Resume card shows stop button in header
    const stopButton = container.querySelector('[data-stop-resume-extract]') as HTMLButtonElement;
    expect(stopButton).toBeTruthy();

    cleanup(container, root);
  });

  it('keeps resume stop action visible when loading during raw edit', async () => {
    const container = createContainer();
    const root = createRoot(container);
    const onStopResumeExtract = vi.fn();

    act(() => {
      root.render(
        <InterviewContextPanel
          resume={{ rawText: '简历内容' }}
          draftResumeText="简历内容"
          isResumeRawEditing={true}
          isResumeLoading={true}
          onStopResumeExtract={onStopResumeExtract}
        />
      );
    });

    const stopButtons = container.querySelectorAll(
      '[data-stop-resume-extract]'
    );
    expect(stopButtons.length).toBeGreaterThan(0);

    await act(async () => {
      fireEvent.click(stopButtons[0] as Element);
    });

    expect(onStopResumeExtract).toHaveBeenCalledTimes(1);

    cleanup(container, root);
  });

  it('shows loading state for job extraction', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextPanel
          job={{ rawText: '岗位描述' }}
          draftJobText="岗位描述"
          isJobLoading={true}
          onSubmitJobExtract={mockOnSubmitJobExtract}
        />
      );
    });

    // When loading, showSummary is true and summary layout is displayed
    // Job card shows stop button in header
    const stopButton = container.querySelector('[data-stop-job-extract]') as HTMLButtonElement;
    expect(stopButton).toBeTruthy();

    cleanup(container, root);
  });

  it('keeps job stop action visible when loading during raw edit', async () => {
    const container = createContainer();
    const root = createRoot(container);
    const onStopJobExtract = vi.fn();

    act(() => {
      root.render(
        <InterviewContextPanel
          job={{ rawText: '岗位描述' }}
          draftJobText="岗位描述"
          isJobRawEditing={true}
          isJobLoading={true}
          onStopJobExtract={onStopJobExtract}
        />
      );
    });

    const stopButtons = container.querySelectorAll('[data-stop-job-extract]');
    expect(stopButtons.length).toBeGreaterThan(0);

    await act(async () => {
      fireEvent.click(stopButtons[0] as Element);
    });

    expect(onStopJobExtract).toHaveBeenCalledTimes(1);

    cleanup(container, root);
  });
});
