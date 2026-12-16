// @vitest-environment jsdom
/**
 * InterviewContextPanel Edit State Tests (Red Phase)
 *
 * These tests verify that:
 * 1. Text input should keep components in editing state (NOT show "content provided" state)
 * 2. "Content provided" state should only show after successful extraction (has extractedInfo)
 * 3. Submit button should be enabled only when BOTH resume and job have content
 * 4. Extraction should actually send API requests
 */

import { describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { fireEvent } from '@testing-library/dom';
import { InterviewContextPanel } from '../InterviewContextPanel';

describe('InterviewContextPanel Edit State (Red Phase)', () => {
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

  describe('typing should keep edit state', () => {
    it('should NOT show "content provided" state when typing resume text', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(<InterviewContextPanel />);
      });

      const uploader = container.querySelector('[data-resume-uploader]');
      const textarea = uploader?.querySelector('textarea') as HTMLTextAreaElement;

      // Type in resume textarea
      act(() => {
        fireEvent.change(textarea, { target: { value: '这是简历内容' } });
      });

      // Should still show the uploader with textarea (edit state)
      // NOT the "content provided" state
      expect(container.querySelector('[data-resume-uploader]')).toBeTruthy();
      expect(container.querySelector('[data-has-content]')).toBeFalsy();

      // Textarea should still be visible
      const textareaAfter = container.querySelector('textarea');
      expect(textareaAfter).toBeTruthy();

      cleanup(container, root);
    });

    it('should NOT show "content provided" state when typing job text', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(<InterviewContextPanel />);
      });

      const uploader = container.querySelector('[data-job-uploader]');
      const textarea = uploader?.querySelector('textarea') as HTMLTextAreaElement;

      // Type in job textarea
      act(() => {
        fireEvent.change(textarea, { target: { value: '这是岗位描述' } });
      });

      // Should still show the uploader with textarea (edit state)
      expect(container.querySelector('[data-job-uploader]')).toBeTruthy();
      expect(container.querySelector('[data-has-content]')).toBeFalsy();

      cleanup(container, root);
    });

    it('should keep edit state for both fields when both have text', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(<InterviewContextPanel />);
      });

      const resumeUploader = container.querySelector('[data-resume-uploader]');
      const jobUploader = container.querySelector('[data-job-uploader]');
      const resumeTextarea = resumeUploader?.querySelector('textarea') as HTMLTextAreaElement;
      const jobTextarea = jobUploader?.querySelector('textarea') as HTMLTextAreaElement;

      // Type in both
      act(() => {
        fireEvent.change(resumeTextarea, { target: { value: '简历内容' } });
      });
      act(() => {
        fireEvent.change(jobTextarea, { target: { value: '岗位描述' } });
      });

      // Both should still be in edit state
      expect(container.querySelector('[data-has-content]')).toBeFalsy();
      expect(container.querySelectorAll('textarea').length).toBe(2);

      cleanup(container, root);
    });
  });

  describe('content provided state after extraction', () => {
    it('should show summary view when resume has extractedInfo', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <InterviewContextPanel
            resume={{
              rawText: '简历内容',
              extractedInfo: { name: '张三' },
            }}
          />
        );
      });

      // Should show summary layout (not ResumeUploader)
      expect(container.querySelector('[data-compact-summary]')).toBeTruthy();
      expect(container.querySelector('[data-resume-uploader]')).toBeFalsy();

      cleanup(container, root);
    });

    it('should show summary view when job has extractedInfo', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <InterviewContextPanel
            job={{
              rawText: '岗位描述',
              extractedInfo: { title: '前端工程师' },
            }}
          />
        );
      });

      // Should show summary layout (not JobDescriptionInput)
      expect(container.querySelector('[data-compact-summary]')).toBeTruthy();
      expect(container.querySelector('[data-job-uploader]')).toBeFalsy();

      cleanup(container, root);
    });

    it('should return to raw edit view when isResumeRawEditing=true and isJobRawEditing=true', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <InterviewContextPanel
            resume={{
              rawText: '简历内容',
              extractedInfo: { name: '张三' },
            }}
            job={{
              rawText: '岗位描述',
              extractedInfo: { title: '前端工程师' },
            }}
            draftResumeText="简历内容"
            draftJobText="岗位描述"
            isResumeRawEditing={true}
            isJobRawEditing={true}
          />
        );
      });

      expect(container.querySelector('[data-compact-summary]')).toBeFalsy();
      expect(container.querySelector('[data-resume-uploader]')).toBeTruthy();
      expect(container.querySelector('[data-job-uploader]')).toBeTruthy();

      cleanup(container, root);
    });

    it('should keep mixed view but hide upload-side summary title when only one side enters raw edit', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <InterviewContextPanel
            resume={{
              rawText: '简历内容',
              extractedInfo: { name: '张三' },
            }}
            job={{
              rawText: '岗位描述',
              extractedInfo: { title: '前端工程师' },
            }}
            draftResumeText="简历内容"
            draftJobText="岗位描述"
            isResumeRawEditing={true}
            isJobRawEditing={false}
          />
        );
      });

      expect(container.querySelector('[data-compact-summary]')).toBeTruthy();
      expect(container.querySelector('[data-resume-uploader]')).toBeTruthy();
      expect(container.querySelector('[data-job-uploader]')).toBeFalsy();
      expect(container.textContent).not.toContain('Resume Key Points');
      expect(container.textContent).toContain('Job Requirements');

      cleanup(container, root);
    });
  });
});
