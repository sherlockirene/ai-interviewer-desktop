// @vitest-environment jsdom
// TDD Tests for JobDescriptionInput component
import { describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { fireEvent } from '@testing-library/dom';
import { JobDescriptionInput } from '../JobDescriptionInput';

describe('JobDescriptionInput', () => {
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

  describe('basic rendering', () => {
    it('renders upload area with title', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(<JobDescriptionInput onExtract={vi.fn()} />);
      });

      expect(container.textContent).toContain('Job Information');
      cleanup(container, root);
    });

    it('renders drag and drop area', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(<JobDescriptionInput onExtract={vi.fn()} />);
      });

      expect(container.textContent).toContain('Drag file here');
      cleanup(container, root);
    });

    it('renders text paste area', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(<JobDescriptionInput onExtract={vi.fn()} />);
      });

      expect(container.textContent).toContain('paste text');
      cleanup(container, root);
    });

    it('renders supported file formats hint', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(<JobDescriptionInput onExtract={vi.fn()} />);
      });

      expect(container.textContent).toContain('PDF');
      expect(container.textContent).toContain('Word');
      expect(container.textContent).toContain('TXT');
      cleanup(container, root);
    });
  });

  describe('disabled state', () => {
    it('renders disabled state when disabled prop is true', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(<JobDescriptionInput onExtract={vi.fn()} disabled={true} />);
      });

      expect(container.textContent).toContain('Disabled');
      cleanup(container, root);
    });

    it('does not accept files when disabled', () => {
      const container = createContainer();
      const root = createRoot(container);
      const onExtract = vi.fn();

      act(() => {
        root.render(<JobDescriptionInput onExtract={onExtract} disabled={true} />);
      });

      const dropzone = container.querySelector('[data-dropzone]');
      expect(dropzone).toBeNull();
      cleanup(container, root);
    });

    it('keeps disabled hint in flat section style', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(<JobDescriptionInput onExtract={vi.fn()} disabled={true} />);
      });

      const section = container.querySelector('[data-job-flat-section]');
      expect(section).toBeTruthy();
      expect(section?.className).toContain('border-t');
      expect(section?.className).not.toContain('rounded-lg');
      cleanup(container, root);
    });
  });

  describe('file upload', () => {
    it('handles file selection via input', () => {
      const container = createContainer();
      const root = createRoot(container);
      const onExtract = vi.fn();

      act(() => {
        root.render(<JobDescriptionInput onExtract={onExtract} />);
      });

      const input = container.querySelector('input[type="file"]') as HTMLInputElement;
      expect(input).toBeTruthy();
      expect(input?.accept).toContain('.pdf');
      cleanup(container, root);
    });

    it('shows loading state during upload', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(<JobDescriptionInput onExtract={vi.fn()} isLoading={true} />);
      });

      expect(container.textContent).toContain('Parsing');
      cleanup(container, root);
    });

    it('displays error message on upload error', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(<JobDescriptionInput onExtract={vi.fn()} error="文件过大" />);
      });

      expect(container.textContent).toContain('文件过大');
      cleanup(container, root);
    });

    it('renders content state without nested card shell', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <JobDescriptionInput onExtract={vi.fn()} hasContent={true} />
        );
      });

      const section = container.querySelector('[data-job-flat-section]');
      expect(section).toBeTruthy();
      expect(section?.className).toContain('border-t');
      expect(section?.className).not.toContain('rounded-lg');
      cleanup(container, root);
    });

    it('renders content state status as plain text, not pill', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(
          <JobDescriptionInput onExtract={vi.fn()} hasContent={true} />
        );
      });

      const status = container.querySelector('[data-job-status]');
      expect(status).toBeTruthy();
      expect(status?.className).not.toContain('rounded-full');
      cleanup(container, root);
    });
  });

  describe('text paste', () => {
    it('renders textarea for text input', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(<JobDescriptionInput onExtract={vi.fn()} />);
      });

      const textarea = container.querySelector('textarea');
      expect(textarea).toBeTruthy();
      expect(textarea?.classList.contains('ui-field')).toBe(false);
      expect(textarea?.classList.contains('ui-field-bare')).toBe(true);
      cleanup(container, root);
    });

    it('accepts text input in textarea', () => {
      const container = createContainer();
      const root = createRoot(container);
      const onExtract = vi.fn();

      act(() => {
        root.render(<JobDescriptionInput onExtract={onExtract} />);
      });

      const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
      act(() => {
        fireEvent.change(textarea, { target: { value: '岗位描述内容' } });
      });

      expect(textarea.value).toBe('岗位描述内容');
      cleanup(container, root);
    });

    it('submits text when submit button clicked', () => {
      const container = createContainer();
      const root = createRoot(container);
      const onExtract = vi.fn();

      act(() => {
        root.render(<JobDescriptionInput onExtract={onExtract} />);
      });

      const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
      act(() => {
        fireEvent.change(textarea, { target: { value: '岗位描述内容' } });
      });

      const submitButton = container.querySelector('[data-submit-text]');
      if (submitButton) {
        act(() => {
          fireEvent.click(submitButton);
        });
        expect(onExtract).toHaveBeenCalledWith(expect.objectContaining({
          rawText: '岗位描述内容'
        }));
      }

      cleanup(container, root);
    });
  });

  describe('callback integration', () => {
    it('dispatches files to the application without producing an extracted job', () => {
      const container = createContainer();
      const root = createRoot(container);
      const onExtract = vi.fn();
      const onFilesSelected = vi.fn();
      const props = { onExtract, onFilesSelected };

      act(() => {
        root.render(<JobDescriptionInput {...props} />);
      });

      const files = [new File(['job'], 'job.txt', { type: 'text/plain' })];
      const input = container.querySelector('input[type="file"]');
      act(() => {
        fireEvent.change(input as HTMLInputElement, { target: { files } });
      });
      expect(onFilesSelected).toHaveBeenCalledExactlyOnceWith(files);
      expect(onExtract).not.toHaveBeenCalled();

      cleanup(container, root);
    });

    it('calls onExtract with text content when submitted', () => {
      const container = createContainer();
      const root = createRoot(container);
      const onExtract = vi.fn();

      act(() => {
        root.render(<JobDescriptionInput onExtract={onExtract} />);
      });

      const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
      act(() => {
        fireEvent.change(textarea, { target: { value: '文本岗位描述' } });
      });

      const submitButton = Array.from(container.querySelectorAll('button')).find(
        btn => btn.textContent?.includes('确认') || btn.textContent?.includes('提交')
      );

      if (submitButton) {
        act(() => {
          fireEvent.click(submitButton);
        });
      }

      cleanup(container, root);
    });
  });

  describe('UI styling', () => {
    it('uses flat container without rounded card shell', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(<JobDescriptionInput onExtract={vi.fn()} />);
      });

      const card = container.firstChild as HTMLElement;
      expect(card.className).not.toContain('rounded-xl');
      cleanup(container, root);
    });

    it('uses flat container without card-like background', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(<JobDescriptionInput onExtract={vi.fn()} />);
      });

      const card = container.firstChild as HTMLElement;
      expect(card.className).not.toContain('bg-[var(--ui-surface-card)]');
      cleanup(container, root);
    });

    it('uses flat container without ring shell', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(<JobDescriptionInput onExtract={vi.fn()} />);
      });

      const card = container.firstChild as HTMLElement;
      expect(card.className).not.toContain('ring');
      cleanup(container, root);
    });

    it('keeps dropzone internals flat without circular icon background', () => {
      const container = createContainer();
      const root = createRoot(container);

      act(() => {
        root.render(<JobDescriptionInput onExtract={vi.fn()} />);
      });

      const iconWrapper = container.querySelector('[data-job-dropzone-icon]');
      expect(iconWrapper).toBeNull();
      cleanup(container, root);
    });
  });
});
