// @vitest-environment jsdom
// 中文：正式简历与岗位入口只分发文件事件，不在 UI 解码或覆盖原文。
import { fireEvent } from '@testing-library/dom';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InterviewContextPanel } from '../InterviewContextPanel';
import { JobDescriptionInput } from '../JobDescriptionInput';
import { ResumeUploader } from '../ResumeUploader';

/** 中文：为每个测试保留实际挂载入口，失败时仍可靠卸载。 */
const mounts: Array<{
  /** 中文：当前用例的 DOM 容器。 */
  container: HTMLDivElement;
  /** 中文：当前用例的 React 挂载根。 */
  root: ReturnType<typeof createRoot>;
}> = [];

afterEach(() => {
  for (const { container, root } of mounts.splice(0)) {
    act(() => root.unmount());
    container.remove();
  }
  vi.restoreAllMocks();
});

/** 中文：创建被测组件容器，统一负责用例结束时清理。 */
const mount = () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mounts.push({ container, root });
  return { container, root };
};

describe.each([
  { name: 'resume', Component: ResumeUploader },
  { name: 'job', Component: JobDescriptionInput },
])('$name document selection boundary', ({ Component }) => {
  it('dispatches selected files without decoding or changing the existing draft', () => {
    const { container, root } = mount();
    const onFilesSelected = vi.fn();
    const onExtract = vi.fn();
    const onChange = vi.fn();
    const readAsText = vi
      .spyOn(FileReader.prototype, 'readAsText')
      .mockImplementation(() => undefined);
    const files = [new File(['%PDF-1.7'], 'resume.pdf', {
      type: 'application/pdf',
    })];
    const props = {
      value: '原有草稿', onFilesSelected, onExtract, onChange,
    };
    act(() => root.render(<Component {...props} />));
    const input = container.querySelector('input[type="file"]');
    expect(input).not.toBeNull();
    act(() => fireEvent.change(input as HTMLInputElement, { target: { files } }));

    expect(onFilesSelected).toHaveBeenCalledExactlyOnceWith(files);
    expect(readAsText).not.toHaveBeenCalled();
    expect(onExtract).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
    expect(container.querySelector('textarea')?.value).toBe('原有草稿');
  });

  it('passes every dropped file to shared validation, including legacy DOC', () => {
    const { container, root } = mount();
    const onFilesSelected = vi.fn();
    const readAsText = vi
      .spyOn(FileReader.prototype, 'readAsText')
      .mockImplementation(() => undefined);
    const files = [
      new File(['legacy'], 'old.doc', { type: 'application/msword' }),
      new File(['notes'], 'notes.md', { type: 'text/markdown' }),
    ];
    const props = { onFilesSelected, onExtract: vi.fn(), value: '保留原稿' };
    act(() => root.render(<Component {...props} />));
    const dropzone = container.querySelector('[data-dropzone]');
    expect(dropzone).not.toBeNull();
    expect(dropzone?.hasAttribute('data-dropzone-compact')).toBe(false);
    act(() => fireEvent.drop(dropzone as Element, { dataTransfer: { files } }));

    expect(onFilesSelected).toHaveBeenCalledExactlyOnceWith(files);
    expect(readAsText).not.toHaveBeenCalled();
    expect(container.querySelector('textarea')?.value).toBe('保留原稿');
  });

  it.each(['.pdf', '.docx', '.txt', '.md', '.png', '.jpg', '.jpeg'])(
    'advertises %s in the native picker',
    extension => {
      const { container, root } = mount();
      act(() => root.render(<Component onExtract={vi.fn()} />));
      const input = container.querySelector('input[type="file"]');
      expect((input as HTMLInputElement).accept.split(',')).toContain(extension);
    }
  );

  it('keeps the editable draft visible while a document parses and dispatches pause/remove', () => {
    const { container, root } = mount();
    const onPauseImport = vi.fn();
    const onRemoveImport = vi.fn();
    const props = {
      onExtract: vi.fn(),
      value: '解析期间保留的原稿',
      documentImport: {
        state: {
          phase: 'parsing' as const,
          fileName: 'new-resume.pdf',
          completedPages: 2,
          totalPages: 5,
        },
        onPauseImport,
        onRemoveImport,
      },
    };
    act(() => root.render(<Component {...props} />));
    expect(container.querySelector('textarea')?.value).toBe('解析期间保留的原稿');
    const status = container.querySelector('[data-document-import-phase="parsing"]');
    expect(status).not.toBeNull();
    expect(status?.textContent).toContain('new-resume.pdf');
    expect(status?.textContent).toContain('2');
    expect(status?.textContent).toContain('5');
    const pause = container.querySelector('[data-document-import-action="pause"]');
    const remove = container.querySelector('[data-document-import-action="remove"]');
    expect(pause).not.toBeNull();
    expect(remove).not.toBeNull();
    act(() => fireEvent.click(pause as Element));
    act(() => fireEvent.click(remove as Element));
    expect(onPauseImport).toHaveBeenCalledOnce();
    expect(onRemoveImport).toHaveBeenCalledOnce();
  });

  it('uses a compact replacement drop target while a file task is present', () => {
    const { container, root } = mount();
    act(() =>
      root.render(
        <Component
          onExtract={vi.fn()}
          value="已识别的资料文本"
          documentImport={{
            state: { phase: 'parsing', fileName: 'resume.pdf' },
          }}
        />
      )
    );

    const dropzone = container.querySelector('[data-dropzone]');
    expect(dropzone?.hasAttribute('data-dropzone-compact')).toBe(true);
  });

  it('opens the native picker from the accessible file-selection button', () => {
    const { container, root } = mount();
    const openPicker = vi
      .spyOn(HTMLInputElement.prototype, 'click')
      .mockImplementation(() => undefined);
    act(() => root.render(<Component onExtract={vi.fn()} />));

    const dropzone = container.querySelector('[data-dropzone]');
    expect(dropzone?.tagName).toBe('BUTTON');
    act(() => fireEvent.click(dropzone as Element));

    expect(openPicker).toHaveBeenCalledOnce();
  });

  it.each(['failed', 'cancelled'] as const)(
    'offers an explicit retry for %s without changing the draft',
    phase => {
      const { container, root } = mount();
      const onRetryImport = vi.fn();
      const onChange = vi.fn();
      const props = {
        onExtract: vi.fn(), onChange, value: '上次原稿',
        documentImport: {
          state: { phase, fileName: 'resume.pdf' },
          onRetryImport,
        },
      };
      act(() => root.render(<Component {...props} />));
      const retry = container.querySelector('[data-document-import-retry]');
      expect(retry).not.toBeNull();
      act(() => fireEvent.click(retry as Element));
      expect(onRetryImport).toHaveBeenCalledOnce();
      expect(onChange).not.toHaveBeenCalled();
      expect(container.querySelector('textarea')?.value).toBe('上次原稿');
    }
  );

  it('lists failed pages and waits for explicit acceptance of partial text', () => {
    const { container, root } = mount();
    const onAcceptPartial = vi.fn();
    const onExtract = vi.fn();
    const props = {
      onExtract, value: '完整旧稿',
      documentImport: {
        state: {
          phase: 'partial' as const,
          fileName: 'mixed.pdf', failedPages: [2, 4],
        },
        onAcceptPartial,
      },
    };
    act(() => root.render(<Component {...props} />));
    const failedPages = container.querySelector('[data-document-import-failed-pages]');
    expect(failedPages?.textContent).toContain('2');
    expect(failedPages?.textContent).toContain('4');
    expect(onAcceptPartial).not.toHaveBeenCalled();
    expect(onExtract).not.toHaveBeenCalled();
    const accept = container.querySelector('[data-document-import-accept-partial]');
    expect(accept).not.toBeNull();
    act(() => fireEvent.click(accept as Element));
    expect(onAcceptPartial).toHaveBeenCalledOnce();
    expect(container.querySelector('textarea')?.value).toBe('完整旧稿');
  });

  it('requires a user action to continue OCR and shows the frozen billing source', () => {
    const { container, root } = mount();
    const onContinueOcr = vi.fn();
    const props = {
      onExtract: vi.fn(), value: '现有原稿',
      documentImport: {
        state: {
          phase: 'waiting_ocr' as const, fileName: 'scan.png',
          ocrSource: 'server' as const, ocrProviderName: 'Selected OCR',
        },
        onContinueOcr,
      },
    };
    act(() => root.render(<Component {...props} />));
    const status = container.querySelector('[data-document-import-phase="waiting_ocr"]');
    expect(status?.textContent).toContain('Selected OCR');
    expect(onContinueOcr).not.toHaveBeenCalled();
    const proceed = container.querySelector('[data-document-import-continue-ocr]');
    expect(proceed).not.toBeNull();
    act(() => fireEvent.click(proceed as Element));
    expect(onContinueOcr).toHaveBeenCalledOnce();
  });

  it('dispatches explicit GB18030 selection rather than decoding in the UI', () => {
    const { container, root } = mount();
    const onEncodingChange = vi.fn();
    const props = {
      onExtract: vi.fn(), value: '原稿',
      documentImport: {
        state: {
          phase: 'failed' as const, fileName: 'resume.txt',
          errorReason: 'invalid_encoding', encoding: 'utf-8' as const,
        },
        onEncodingChange,
      },
    };
    act(() => root.render(<Component {...props} />));
    const encoding = container.querySelector('[data-document-import-encoding]');
    expect(encoding).not.toBeNull();
    act(() => fireEvent.change(encoding as Element, { target: { value: 'gb18030' } }));
    expect(onEncodingChange).toHaveBeenCalledExactlyOnceWith('gb18030');
  });
});

describe.each([
  { name: 'initial inputs', resume: null, job: null, editing: false },
  {
    name: 'single raw edit',
    resume: { rawText: '旧简历', extractedInfo: { name: '候选人' } },
    job: { rawText: '旧岗位', extractedInfo: { title: '工程师' } },
    editing: true,
  },
  {
    name: 'missing source beside a result',
    resume: null,
    job: { rawText: '旧岗位', extractedInfo: { title: '工程师' } },
    editing: false,
  },
])('production panel path: $name', ({ resume, job, editing }) => {
  it('forwards file selection to the application callback', () => {
    const { container, root } = mount();
    const onResumeFilesSelected = vi.fn();
    const files = [new File(['resume'], 'resume.txt', { type: 'text/plain' })];
    vi.spyOn(FileReader.prototype, 'readAsText').mockImplementation(() => undefined);
    const props = {
      resume, job,
      draftResumeText: '现有原稿',
      draftJobText: '现有岗位',
      isResumeRawEditing: editing,
      onResumeFilesSelected,
    };
    act(() => root.render(<InterviewContextPanel {...props} />));
    const input = container.querySelector('[data-resume-uploader] input[type="file"]');
    expect(input).not.toBeNull();
    act(() => fireEvent.change(input as HTMLInputElement, { target: { files } }));

    expect(onResumeFilesSelected).toHaveBeenCalledExactlyOnceWith(files);
  });

  it('blocks extraction of an unaccepted partial document', () => {
    const { container, root } = mount();
    const onSubmitResumeExtract = vi.fn();
    const props = {
      resume, job,
      draftResumeText: '原有完整稿', draftJobText: '岗位',
      isResumeRawEditing: editing,
      onSubmitResumeExtract,
      resumeDocumentImport: {
        state: { phase: 'partial' as const, fileName: 'mixed.pdf', failedPages: [2] },
        onAcceptPartial: vi.fn(),
      },
    };
    act(() => root.render(<InterviewContextPanel {...props} />));
    const extract = container.querySelector('[data-submit-resume-extract]') as HTMLButtonElement;
    expect(extract).not.toBeNull();
    expect(extract.disabled).toBe(true);
    act(() => fireEvent.click(extract));
    expect(onSubmitResumeExtract).not.toHaveBeenCalled();
  });
});
