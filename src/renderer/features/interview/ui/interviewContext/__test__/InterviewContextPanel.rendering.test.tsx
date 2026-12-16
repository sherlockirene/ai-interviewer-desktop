// @vitest-environment jsdom
// Rendering and state tests for InterviewContextPanel.

import { describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { InterviewContextPanel } from '../InterviewContextPanel';
import { INTERVIEW_CONTEXT_TEXT } from '../../../text/interviewText';
import type { AiTokenTelemetrySnapshot } from 'lib/ai/types';
import {
  getAiTaskPresentationRegistry,
  type AiTaskPresentationScope,
} from 'renderer/application/flows/ai/aiTaskPresentationStore';

import {
  cleanup,
  createContainer,
  mockJobInfo,
  mockResumeInfo,
} from './interviewContextPanelTestUtils';

describe('InterviewContextPanel rendering', () => {
  it('renders panel with title', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<InterviewContextPanel />);
    });

    expect(
      container.querySelector('[data-testid="context-header-toggle"]')
    ).toBeTruthy();
    cleanup(container, root);
  });

  it('renders two column layout', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<InterviewContextPanel />);
    });

    expect(container.textContent).toContain('Candidate Resume');
    expect(container.textContent).toContain('Job');
    cleanup(container, root);
  });

  it('renders upload components when no data', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<InterviewContextPanel />);
    });

    expect(container.textContent).toContain('Candidate Resume');
    expect(container.textContent).toContain('Job Description');
    expect(container.textContent).not.toContain('Upload Resume');
    expect(container.querySelector('[data-context-card]')).toBeNull();
    cleanup(container, root);
  });

  it('renders disabled state when disabled prop is true', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<InterviewContextPanel disabled={true} />);
    });

    expect(container.textContent).toContain('Disabled');
    expect(container.textContent).toContain('settings');
    cleanup(container, root);
  });

  it('renders controlled collapsed state without disabling context', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<InterviewContextPanel collapsed={true} />);
    });

    const panel = container.querySelector(
      '[data-testid="interview-context-panel"]'
    );
    expect(panel?.getAttribute('data-collapsed')).toBe('true');
    expect(container.textContent).not.toContain('Disabled');
    cleanup(container, root);
  });

  it('renders resume summary when resume data exists', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<InterviewContextPanel resume={mockResumeInfo} />);
    });

    expect(container.textContent).toContain('张三');
    expect(container.textContent).toContain('Resume Key Points');
    cleanup(container, root);
  });

  it('renders job summary when job data exists', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<InterviewContextPanel job={mockJobInfo} />);
    });

    expect(container.textContent).toContain('高级前端工程师');
    expect(container.textContent).toContain('Job Requirements');
    cleanup(container, root);
  });

  it('renders a summary-only quality partial in the result view without failure state', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextPanel
          resume={{
            rawText: '简历原文',
            extractedInfo: {},
            compactSummary: '候选人具备多年平台项目经验',
            extractionQuality: {
              contractVersion: 'resume-context-quality-v1',
              state: 'partial',
              corePercentage: 0,
              groups: [],
              acceptedPaths: [],
              extensionPaths: [],
            },
          }}
          resumeStatus="success"
        />
      );
    });

    expect(container.querySelector('[data-compact-summary]')).toBeTruthy();
    expect(container.textContent).toContain('候选人具备多年平台项目经验');
    expect(container.textContent).toContain('0%');
    expect(container.textContent).not.toContain('Extraction Failed');
    cleanup(container, root);
  });

  it('renders both summaries when both data exist', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextPanel
          resume={mockResumeInfo}
          job={mockJobInfo}
        />
      );
    });

    expect(container.textContent).toContain('张三');
    expect(container.textContent).toContain('高级前端工程师');
    cleanup(container, root);
  });

  it('aligns the desktop context card row with the QA card side gutters', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextPanel
          resume={mockResumeInfo}
          job={mockJobInfo}
        />
      );
    });

    const cardGrid = container.querySelector('[data-context-cards-grid]');
    expect(cardGrid).toBeTruthy();
    expect(cardGrid?.className).toContain('lg:mx-[15px]');
    expect(cardGrid?.querySelectorAll('[data-context-card]')).toHaveLength(2);
    cleanup(container, root);
  });

  it('groups each upload flow into a theme-aligned peer card', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<InterviewContextPanel />);
    });

    const inputRail = container.querySelector(
      '[data-testid="interview-context-input-rail"]'
    );
    const inputGrid = inputRail?.querySelector('[data-two-column]');
    const resumeCard = inputGrid?.querySelector(
      '[data-context-input-card="resume"]'
    );
    const jobCard = inputGrid?.querySelector(
      '[data-context-input-card="job"]'
    );
    const resumeButton = inputGrid?.querySelector(
      '[data-submit-resume-extract]'
    );
    const jobButton = inputGrid?.querySelector('[data-submit-job-extract]');
    const dropzones = inputGrid?.querySelectorAll('[data-dropzone]');
    const headerToggle = container.querySelector(
      '[data-testid="context-header-toggle"]'
    );

    expect(inputRail?.className).toContain('lg:mx-[15px]');
    expect(inputGrid).toBeTruthy();
    expect(inputGrid?.querySelectorAll('[data-context-input-card]')).toHaveLength(2);
    expect(resumeCard?.className).toContain('rounded-xl');
    expect(resumeCard?.className).toContain('bg-[var(--ui-surface-card)]');
    expect(jobCard?.className).toContain('rounded-xl');
    expect(jobCard?.className).toContain('bg-[var(--ui-surface-card)]');
    expect(resumeCard?.contains(resumeButton ?? null)).toBe(true);
    expect(jobCard?.contains(jobButton ?? null)).toBe(true);
    expect(resumeCard?.className).toContain('flex-col');
    expect(jobCard?.className).toContain('flex-col');
    expect(resumeButton?.className).toContain('mt-auto');
    expect(jobButton?.className).toContain('mt-auto');
    expect(resumeButton?.className).toContain('self-end');
    expect(jobButton?.className).toContain('self-end');
    expect(resumeButton?.hasAttribute('disabled')).toBe(true);
    expect(resumeButton?.className).toContain(
      'disabled:bg-[var(--ui-surface-raised)]'
    );
    expect(dropzones).toHaveLength(2);
    dropzones?.forEach(dropzone => {
      expect(dropzone.className).toContain('rounded-lg');
      expect(dropzone.className).toContain('bg-[var(--ui-surface-raised)]');
    });
    expect(headerToggle?.className).toContain('rounded-lg');
    expect(
      container.querySelector('[data-testid="context-status-chip-resume"]')
    ).toBeTruthy();
    expect(
      container.querySelector('[data-testid="context-status-chip-job"]')
    ).toBeTruthy();
    cleanup(container, root);
  });

  it('uses the shared compact extraction action when input is available', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextPanel
          draftResumeText="简历内容"
          draftJobText="岗位内容"
        />
      );
    });

    const resumeButton = container.querySelector(
      '[data-submit-resume-extract]'
    ) as HTMLButtonElement;
    const jobButton = container.querySelector(
      '[data-submit-job-extract]'
    ) as HTMLButtonElement;

    expect(resumeButton.disabled).toBe(false);
    expect(jobButton.disabled).toBe(false);
    [resumeButton, jobButton].forEach(button => {
      expect(button.className).toContain('ui-context-extract-action');
      expect(button.className).not.toContain('w-full');
    });
    cleanup(container, root);
  });

  it('does not render per-side re-extract actions in summary view', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextPanel
          resume={mockResumeInfo}
          job={mockJobInfo}
        />
      );
    });

    expect(container.textContent).not.toContain('重新提取');
    cleanup(container, root);
  });

  it('shows loading state for resume extraction', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<InterviewContextPanel isResumeLoading={true} />);
    });

    // 中文：提取中进入稳定状态面板，不再使用孤立的等待文案。
    expect(container.querySelector('[data-context-loading-state]')).toBeTruthy();
    expect(container.textContent).toContain(INTERVIEW_CONTEXT_TEXT.resume.status.loadingTitle);
    cleanup(container, root);
  });

  it('shows loading state for job extraction', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<InterviewContextPanel isJobLoading={true} />);
    });

    // 中文：岗位提取同样使用稳定的状态面板。
    expect(container.querySelector('[data-context-loading-state]')).toBeTruthy();
    expect(container.textContent).toContain(INTERVIEW_CONTEXT_TEXT.job.status.loadingTitle);
    cleanup(container, root);
  });

  it('shows a recoverable resume failure surface when no result exists', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextPanel
          resumeStatus="error"
          draftResumeText="保留的简历原文"
        />
      );
    });

    expect(container.textContent).toContain('Extraction Failed');
    expect(container.querySelector('[data-context-error-state]')).toBeTruthy();
    expect(container.querySelector('[data-context-retry]')).toBeTruthy();
    expect(container.querySelector('[data-context-return-upload]')).toBeTruthy();
    cleanup(container, root);
  });

  it('shows a recoverable job failure surface when no result exists', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextPanel
          jobStatus="error"
          draftJobText="保留的岗位原文"
        />
      );
    });

    expect(container.textContent).toContain('Extraction Failed');
    expect(container.querySelector('[data-context-error-state]')).toBeTruthy();
    expect(container.querySelector('[data-context-retry]')).toBeTruthy();
    expect(container.querySelector('[data-context-return-upload]')).toBeTruthy();
    cleanup(container, root);
  });

  it('shows the existing job upload surface instead of an empty job card when no job source exists', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextPanel
          resume={{ rawText: '保留的简历原文', extractedInfo: {} }}
          draftResumeText="保留的简历原文"
          resumeStatus="error"
          onSubmitResumeExtract={() => undefined}
          onStartResumeRawEdit={() => undefined}
          onSubmitJobExtract={() => undefined}
        />
      );
    });

    expect(container.querySelector('[data-context-card="resume"]')).toBeTruthy();
    expect(container.querySelector('[data-context-card="job"]')).toBeNull();
    expect(container.querySelector('[data-context-upload-side="job"]')).toBeTruthy();
    expect(container.querySelector('[data-submit-job-extract]')).toBeTruthy();
    expect(container.textContent).not.toContain('暂无岗位信息');
    expect(container.textContent).not.toContain('No job information');
    cleanup(container, root);
  });

  it('shows the existing resume upload surface instead of an empty resume card when no resume source exists', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextPanel
          job={{ rawText: '保留的岗位原文', extractedInfo: {} }}
          draftJobText="保留的岗位原文"
          jobStatus="error"
          onSubmitJobExtract={() => undefined}
          onStartJobRawEdit={() => undefined}
          onSubmitResumeExtract={() => undefined}
        />
      );
    });

    expect(container.querySelector('[data-context-card="job"]')).toBeTruthy();
    expect(container.querySelector('[data-context-card="resume"]')).toBeNull();
    expect(container.querySelector('[data-context-upload-side="resume"]')).toBeTruthy();
    expect(container.querySelector('[data-submit-resume-extract]')).toBeTruthy();
    expect(container.textContent).not.toContain('暂无简历信息');
    expect(container.textContent).not.toContain('No resume information');
    cleanup(container, root);
  });

  it('returns to the full upload view when terminal status has no source or result', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextPanel
          resumeStatus="error"
          jobStatus="persistence_failed"
        />
      );
    });

    expect(container.querySelector('[data-two-column]')).toBeTruthy();
    expect(container.querySelector('[data-context-card]')).toBeNull();
    expect(container.querySelector('[data-context-error-state]')).toBeNull();
    expect(container.textContent).not.toContain('暂无简历信息');
    expect(container.textContent).not.toContain('暂无岗位信息');
    cleanup(container, root);
  });

  it('keeps upload view and shows resume token usage details after cancelled extraction', () => {
    const container = createContainer();
    const root = createRoot(container);
    const resumeTelemetry: AiTokenTelemetrySnapshot = {
      estimatedInputTokens: 900,
      estimatedOutputTokens: 300,
      actualInputTokens: 860,
      actualOutputTokens: 240,
      source: 'provider_usage',
    };

    act(() => {
      root.render(
        <InterviewContextPanel
          resume={null}
          job={null}
          isResumeRawEditing={true}
          isJobRawEditing={true}
          resumeStatus="error"
          resumeExtractionTokenTelemetry={resumeTelemetry}
          resumeExtractionPerformance={{
            totalDurationMs: 700,
            firstTokenLatencyMs: 88,
            streamDeltaCount: 4,
            streamFallbackOccurred: false,
          }}
        />
      );
    });

    expect(container.querySelector('[data-resume-uploader]')).toBeTruthy();
    expect(container.textContent).toContain('Details');
    cleanup(container, root);
  });

  it('keeps résumé and job cards distinct without a redundant outer card', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextPanel
          resume={mockResumeInfo}
          job={mockJobInfo}
        />
      );
    });

    const panel = container.querySelector('[data-interview-context-panel]');
    const resumeCard = container.querySelector(
      '[data-context-card="resume"]'
    );
    const jobCard = container.querySelector('[data-context-card="job"]');
    const stickyHeader = container.querySelector(
      '[data-context-sticky-header]'
    );

    expect(panel?.classList.contains('rounded-none')).toBe(true);
    expect(panel?.classList.contains('border-transparent')).toBe(true);
    expect(panel?.classList.contains('bg-transparent')).toBe(true);
    expect(panel?.classList.contains('p-0')).toBe(true);
    expect(resumeCard?.classList.contains('rounded-xl')).toBe(true);
    expect(resumeCard?.classList.contains('border')).toBe(true);
    expect(resumeCard?.classList.contains('shadow-none')).toBe(true);
    expect(jobCard?.classList.contains('rounded-xl')).toBe(true);
    expect(jobCard?.classList.contains('border')).toBe(true);
    expect(jobCard?.classList.contains('shadow-none')).toBe(true);
    expect(stickyHeader?.classList.contains('-mx-4')).toBe(false);
    expect(stickyHeader?.classList.contains('px-4')).toBe(false);
    expect(stickyHeader?.classList.contains('pb-3')).toBe(true);
    expect(
      stickyHeader?.classList.contains('bg-[var(--ui-surface-base)]')
    ).toBe(true);
    cleanup(container, root);
  });

  it('uses the word clouds as the structured detail toggles without a separate button', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextPanel
          resume={mockResumeInfo}
          job={mockJobInfo}
        />
      );
    });

    const cardHeaders = container.querySelectorAll(
      '[data-context-card-header]'
    );
    const resultFooters = container.querySelectorAll(
      '[data-context-result-footer]'
    );
    const cloudToggles = container.querySelectorAll('[data-context-cloud-toggle]');

    expect(cardHeaders.length).toBe(2);
    cardHeaders.forEach(header => {
      expect(header.classList.contains('border-b-0')).toBe(true);
      expect(header.classList.contains('border-b')).toBe(false);
      expect(header.classList.contains('pb-2')).toBe(true);
    });
    expect(resultFooters.length).toBe(2);
    resultFooters.forEach(footer => {
      expect(footer.classList.contains('border-t-0')).toBe(true);
      expect(footer.classList.contains('mt-1')).toBe(true);
      expect(footer.classList.contains('min-h-0')).toBe(true);
      expect(footer.classList.contains('pt-2')).toBe(true);
    });
    expect(container.querySelector('[data-summary-expand-toggle]')).toBeNull();
    expect(cloudToggles).toHaveLength(2);
    cloudToggles.forEach(toggle => {
      expect(toggle.getAttribute('role')).toBe('button');
      expect(toggle.getAttribute('tabindex')).toBe('0');
      expect(toggle.getAttribute('aria-expanded')).toBe('false');
      expect(toggle.classList.contains('cursor-pointer')).toBe(true);
    });
    cleanup(container, root);
  });

  it('keeps header sticky in expanded mode for always-available collapse', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<InterviewContextPanel />);
    });

    const stickyHeader = container.querySelector('[data-context-sticky-header]');
    expect(stickyHeader).toBeTruthy();
    expect(stickyHeader?.className).toContain('sticky');
    expect(stickyHeader?.className).toContain('top-0');
    cleanup(container, root);
  });

  it('has two column layout structure', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(<InterviewContextPanel />);
    });

    const grid = container.querySelector('[data-two-column]');
    expect(grid).toBeTruthy();
    cleanup(container, root);
  });

  it('does not render interview summary section when compactSummary is provided', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextPanel
          resume={mockResumeInfo}
          job={mockJobInfo}
        />
      );
    });

    expect(container.textContent).not.toContain('面试摘要');
    expect(container.textContent).toContain('Extracted');
    expect(container.textContent).toContain('Extracted');
    cleanup(container, root);
  });

  it('renders list-based structured fields as colored chips in summary view', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextPanel
          resume={mockResumeInfo}
          job={mockJobInfo}
        />
      );
    });

    const expandCloud = container.querySelector('[data-context-cloud-toggle="resume"]');
    if (expandCloud) {
      act(() => {
        expandCloud.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
    }

    const chips = container.querySelectorAll('[data-tag]');
    expect(chips.length).toBeGreaterThan(0);
    expect(container.textContent).toContain('React');
    expect(container.textContent).toContain('TypeScript');
    cleanup(container, root);
  });

  it('does not render legacy global raw edit button when structured panel is shown', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextPanel
          resume={mockResumeInfo}
          job={mockJobInfo}
        />
      );
    });

    const editButton = container.querySelector('[data-edit-raw]');
    expect(editButton).toBeNull();
    expect(
      container.querySelector('[data-reupload-resume-raw]')
    ).toBeTruthy();
    expect(
      container.querySelector('[data-reupload-job-raw]')
    ).toBeTruthy();
    cleanup(container, root);
  });

  it('does not render raw source text in structured panel view', () => {
    const container = createContainer();
    const root = createRoot(container);

    act(() => {
      root.render(
        <InterviewContextPanel
          resume={mockResumeInfo}
          job={mockJobInfo}
        />
      );
    });

    expect(container.textContent).not.toContain(mockResumeInfo.rawText);
    expect(container.textContent).not.toContain(mockJobInfo.rawText);
    expect(container.textContent).not.toContain('修改面试上下文');

    cleanup(container, root);
  });

  it('renders streaming partial text in the resume card', () => {
    const container = createContainer();
    const root = createRoot(container);
    const scope: AiTaskPresentationScope = {
      /** 中文：测试流式展示所属的面试会话。 */
      sessionId: 'context-panel-render-session',
      /** 中文：测试请求使用简历提取任务类型。 */
      taskType: 'interview-context-resume',
      /** 中文：测试请求目标是简历。 */
      target: 'resume',
      /** 中文：测试请求的唯一编号。 */
      requestId: 'context-panel-render-request',
    };
    const store = getAiTaskPresentationRegistry().getOrCreate(scope);

    act(() => {
      root.render(
        <InterviewContextPanel
          resume={{ rawText: '简历原文', extractedInfo: { name: '张三' } }}
          job={{ rawText: '岗位原文', extractedInfo: { title: '前端' } }}
          isResumeLoading
          resumePresentationScope={scope}
        />
      );
    });

    act(() => {
      store.publish({
        scope,
        phase: 'streaming',
        rawText: '{"extractedInfo":{"name":"张三"}}',
      });
    });

    // Stream viewer is shown in summary layout when not in raw editing
    expect(
      container.querySelector('[data-resume-stream-preview]')
    ).toBeTruthy();
    const preview = container.querySelector('[data-resume-stream-preview]')!;
    expect(preview.textContent).toContain('张三');
    const toggle = preview.previousElementSibling!.querySelector('button')!;
    act(() => toggle.click());
    expect(preview.textContent).toBe('{"extractedInfo":{"name":"张三"}}');

    cleanup(container, root);
    getAiTaskPresentationRegistry().release(scope);
  });
});
