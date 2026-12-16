// @vitest-environment jsdom
/**
 * Icon Button UI Tests
 *
 * Tests verifying that cancel/exit buttons are icon buttons (not text)
 * and that different modes show correct buttons only
 */

import { describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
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

describe('Icon Button UI', () => {
  describe('Input View cancel buttons', () => {
    it('shows icon button (not text) for resume cancel in Input View', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <InterviewContextPanel
            resume={{ rawText: '简历内容' } as ResumeInfo}
            job={{ rawText: '岗位描述' } as JobDescriptionInfo}
            isResumeRawEditing={true}
            isJobRawEditing={false}
            draftResumeText="简历内容"
            draftJobText="岗位描述"
          />
        );
      });

      // Cancel button should exist with data attribute
      const cancelButton = container.querySelector('[data-cancel-resume-raw-edit]');
      expect(cancelButton).toBeTruthy();

      // Should be an icon button (contain SVG), not text "cancel"
      const svg = cancelButton?.querySelector('svg');
      expect(svg).toBeTruthy();

      // Should NOT contain text "cancel"
      expect(cancelButton?.textContent?.toLowerCase()).not.toContain('cancel');

      cleanup(container, root);
    });

    it('shows icon button (not text) for job cancel in Input View', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <InterviewContextPanel
            resume={{ rawText: '简历内容' } as ResumeInfo}
            job={{ rawText: '岗位描述' } as JobDescriptionInfo}
            isResumeRawEditing={false}
            isJobRawEditing={true}
            draftResumeText="简历内容"
            draftJobText="岗位描述"
          />
        );
      });

      const cancelButton = container.querySelector('[data-cancel-job-raw-edit]');
      expect(cancelButton).toBeTruthy();

      const svg = cancelButton?.querySelector('svg');
      expect(svg).toBeTruthy();

      expect(cancelButton?.textContent?.toLowerCase()).not.toContain('cancel');

      cleanup(container, root);
    });
  });

  describe('Card raw edit mode - shows only cancel button', () => {
    it('shows only cancel icon button in resume raw edit mode (Summary View)', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <InterviewContextPanel
            resume={{ rawText: '新简历', extractedInfo: { name: '张三' } } as ResumeInfo}
            job={{ rawText: '岗位描述', extractedInfo: { title: '前端' } } as JobDescriptionInfo}
            isResumeRawEditing={true}
            isJobRawEditing={false}
            draftResumeText="新简历"
            draftJobText="岗位描述"
          />
        );
      });

      // Resume should show cancel button (icon)
      const cancelButton = container.querySelector('[data-cancel-resume-raw-edit]');
      expect(cancelButton).toBeTruthy();
      expect(cancelButton?.querySelector('svg')).toBeTruthy();

      // Should NOT show upload button
      expect(container.querySelector('[data-testid="reupload-resume-raw"]')).toBeFalsy();

      // Should NOT show edit button
      expect(container.querySelector('[data-testid="edit-resume-structured"]')).toBeFalsy();

      cleanup(container, root);
    });

    it('shows only cancel icon button in job raw edit mode (Summary View)', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <InterviewContextPanel
            resume={{ rawText: '简历内容', extractedInfo: { name: '张三' } } as ResumeInfo}
            job={{ rawText: '新岗位', extractedInfo: { title: '前端' } } as JobDescriptionInfo}
            isResumeRawEditing={false}
            isJobRawEditing={true}
            draftResumeText="简历内容"
            draftJobText="新岗位"
          />
        );
      });

      // Job should show cancel button (icon)
      const cancelButton = container.querySelector('[data-cancel-job-raw-edit]');
      expect(cancelButton).toBeTruthy();
      expect(cancelButton?.querySelector('svg')).toBeTruthy();

      // Should NOT show upload button
      expect(container.querySelector('[data-testid="reupload-job-raw"]')).toBeFalsy();

      // Should NOT show edit button
      expect(container.querySelector('[data-testid="edit-job-structured"]')).toBeFalsy();

      cleanup(container, root);
    });
  });

  describe('Card structured edit mode - shows only done/cancel buttons', () => {
    it('shows only done and cancel buttons in resume structured edit mode', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <InterviewContextPanel
            resume={{ rawText: '简历内容', extractedInfo: { name: '张三' } } as ResumeInfo}
            job={{ rawText: '岗位描述', extractedInfo: { title: '前端' } } as JobDescriptionInfo}
            isResumeStructuredEditing={true}
            isJobStructuredEditing={false}
            draftResumeText="简历内容"
            draftJobText="岗位描述"
          />
        );
      });

      // Should show done button
      expect(container.querySelector('[data-testid="done-resume-structured"]')).toBeTruthy();

      // Should show cancel button
      expect(container.querySelector('[data-testid="cancel-resume-structured"]')).toBeTruthy();

      // Should NOT show upload button
      expect(container.querySelector('[data-testid="reupload-resume-raw"]')).toBeFalsy();

      // Should NOT show edit button
      expect(container.querySelector('[data-testid="edit-resume-structured"]')).toBeFalsy();

      cleanup(container, root);
    });

    it('shows only done and cancel buttons in job structured edit mode', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <InterviewContextPanel
            resume={{ rawText: '简历内容', extractedInfo: { name: '张三' } } as ResumeInfo}
            job={{ rawText: '岗位描述', extractedInfo: { title: '前端' } } as JobDescriptionInfo}
            isResumeStructuredEditing={false}
            isJobStructuredEditing={true}
            draftResumeText="简历内容"
            draftJobText="岗位描述"
          />
        );
      });

      // Should show done button
      expect(container.querySelector('[data-testid="done-job-structured"]')).toBeTruthy();

      // Should show cancel button
      expect(container.querySelector('[data-testid="cancel-job-structured"]')).toBeTruthy();

      // Should NOT show upload button
      expect(container.querySelector('[data-testid="reupload-job-raw"]')).toBeFalsy();

      // Should NOT show edit button
      expect(container.querySelector('[data-testid="edit-job-structured"]')).toBeFalsy();

      cleanup(container, root);
    });
  });

  describe('Normal view mode - shows upload and edit buttons', () => {
    it('shows upload and edit buttons in normal view mode', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <InterviewContextPanel
            resume={{ rawText: '简历内容', extractedInfo: { name: '张三' } } as ResumeInfo}
            job={{ rawText: '岗位描述', extractedInfo: { title: '前端' } } as JobDescriptionInfo}
            isResumeRawEditing={false}
            isJobRawEditing={false}
            isResumeStructuredEditing={false}
            isJobStructuredEditing={false}
            draftResumeText="简历内容"
            draftJobText="岗位描述"
          />
        );
      });

      // Should show upload button
      expect(container.querySelector('[data-testid="reupload-resume-raw"]')).toBeTruthy();
      expect(container.querySelector('[data-testid="reupload-job-raw"]')).toBeTruthy();

      // Should show edit button
      expect(container.querySelector('[data-testid="edit-resume-structured"]')).toBeTruthy();
      expect(container.querySelector('[data-testid="edit-job-structured"]')).toBeTruthy();

      // Should NOT show cancel buttons
      expect(container.querySelector('[data-cancel-resume-raw-edit]')).toBeFalsy();
      expect(container.querySelector('[data-cancel-job-raw-edit]')).toBeFalsy();

      cleanup(container, root);
    });
  });
});
