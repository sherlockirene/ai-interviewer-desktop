// @vitest-environment jsdom
/**
 * ResumeUploader Simplified Flow Tests (Red Phase)
 *
 * These tests verify the simplified flow where:
 * - "确认提交" button is removed
 * - onChange callback notifies parent of text changes immediately
 * - File upload triggers onExtract immediately (unchanged)
 */

import { describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { fireEvent } from '@testing-library/dom';
import { ResumeUploader } from '../ResumeUploader';

describe('ResumeUploader - Simplified Flow (Red Phase)', () => {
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

  describe('simplified text input flow', () => {
    it('should NOT render submit button for text input', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(<ResumeUploader label="Resume" value="" onChange={vi.fn()} onExtract={vi.fn()} />);
      });

      // Should not have "确认提交" or any submit button
      const submitButton = container.querySelector('[data-submit-text]');
      expect(submitButton).toBeNull();

      // Should not have any button containing "确认" or "提交"
      const buttons = container.querySelectorAll('button');
      const hasSubmitButton = Array.from(buttons).some(btn =>
        btn.textContent?.includes('确认') ||
        btn.textContent?.includes('提交')
      );
      expect(hasSubmitButton).toBe(false);

      cleanup(container, root);
    });

    it('should call onChange when text is entered in textarea', () => {
      const container = createContainer();
      const root = createRoot(container);
      const onChange = vi.fn();

      act(() => {
        root.render(<ResumeUploader label="Resume" value="" onChange={onChange} onExtract={vi.fn()} />);
      });

      const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
      act(() => {
        fireEvent.change(textarea, { target: { value: '我的简历内容' } });
      });

      expect(onChange).toHaveBeenCalledWith('我的简历内容');
      cleanup(container, root);
    });

    it('should call onChange with trimmed text', () => {
      const container = createContainer();
      const root = createRoot(container);
      const onChange = vi.fn();

      act(() => {
        root.render(<ResumeUploader label="Resume" value="" onChange={onChange} onExtract={vi.fn()} />);
      });

      const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
      act(() => {
        fireEvent.change(textarea, { target: { value: '  带空格的简历内容  ' } });
      });

      expect(onChange).toHaveBeenCalledWith('带空格的简历内容');
      cleanup(container, root);
    });

    it('should NOT call onExtract when text changes (only onChange)', () => {
      const container = createContainer();
      const root = createRoot(container);
      const onExtract = vi.fn();
      const onChange = vi.fn();

      act(() => {
        root.render(<ResumeUploader label="Resume" value="" onChange={onChange} onExtract={onExtract} />);
      });

      const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
      act(() => {
        fireEvent.change(textarea, { target: { value: '简历内容' } });
      });

      expect(onChange).toHaveBeenCalled();
      expect(onExtract).not.toHaveBeenCalled();
      cleanup(container, root);
    });

    it('should have placeholder text in textarea', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(<ResumeUploader label="Resume" value="" onChange={vi.fn()} onExtract={vi.fn()} />);
      });

      const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
      expect(textarea.placeholder).toContain('Paste resume');
      cleanup(container, root);
    });
  });

  describe('controlled value support', () => {
    it('should support value prop for controlled input', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(<ResumeUploader label="Resume" value="预设内容" onChange={vi.fn()} onExtract={vi.fn()} />);
      });

      const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
      expect(textarea.value).toBe('预设内容');
      cleanup(container, root);
    });

    it('should update textarea when value prop changes', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(<ResumeUploader label="Resume" value="初始内容" onChange={vi.fn()} onExtract={vi.fn()} />);
      });

      const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
      expect(textarea.value).toBe('初始内容');

      act(() => {
        root.render(<ResumeUploader label="Resume" value="更新内容" onChange={vi.fn()} onExtract={vi.fn()} />);
      });

      expect(textarea.value).toBe('更新内容');
      cleanup(container, root);
    });
  });

  describe('file upload (unchanged behavior)', () => {
    it('should still render file upload area', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(<ResumeUploader label="Resume" value="" onChange={vi.fn()} onExtract={vi.fn()} />);
      });

      const dropzone = container.querySelector('[data-dropzone]');
      expect(dropzone).toBeTruthy();
      cleanup(container, root);
    });

    it('should have file input for upload', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(<ResumeUploader label="Resume" value="" onChange={vi.fn()} onExtract={vi.fn()} />);
      });

      const input = container.querySelector('input[type="file"]');
      expect(input).toBeTruthy();
      cleanup(container, root);
    });
  });

  describe('disabled state with onChange', () => {
    it('should not call onChange when disabled', () => {
      const container = createContainer();
      const root = createRoot(container);
      const onChange = vi.fn();

      act(() => {
        root.render(<ResumeUploader label="Resume" value="" onChange={onChange} onExtract={vi.fn()} disabled={true} />);
      });

      // In disabled state, textarea should not exist or be disabled
      const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
      if (textarea) {
        expect(textarea.disabled).toBe(true);
      }

      cleanup(container, root);
    });
  });
});
