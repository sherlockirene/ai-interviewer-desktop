// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  DocumentImportControl,
  DocumentImportViewState,
} from '../documentImportTypes';
import type { DocumentImportStatusText } from '../DocumentImportStatus';
import { DocumentImportStatus } from '../DocumentImportStatus';

afterEach(() => cleanup());

const text = {
  phase: {
    idle: 'Ready',
    validating: 'Checking file',
    parsing: 'Parsing document',
    waiting_ocr: 'Waiting for OCR',
    ocr: 'Recognizing pages',
    preview: 'Document ready',
    partial: 'Some pages need attention',
    failed: 'Import failed',
    cancelled: 'Import cancelled',
  },
  pages: (completed: number, total: number) => `${completed} / ${total} pages`,
  failedPages: (pages: number[]) => `Failed pages: ${pages.join(', ')}`,
  ocrRoute: (provider: string, source: string) => `${provider} · ${source}`,
  ocrConfigure: 'Select and configure OCR before continuing.',
  source: { local: 'Local', byok: 'BYOK', server: 'Server' },
  cancel: 'Cancel parsing',
  retry: 'Retry parsing',
  acceptPartial: 'Accept partial document',
  continueOcr: 'Continue OCR',
  encoding: 'Text encoding',
  utf8: 'UTF-8',
  gb18030: 'GB18030',
  pageOcr: {
    pageRangeLabel: 'Pages to re-recognize',
    pageRangePlaceholder: 'e.g. 1, 3-5',
    action: 'Recognize selected pages',
  },
} as unknown as DocumentImportStatusText;

const makeControl = (
  canReRecognizePages: boolean,
  onRequestOcrPages = vi.fn()
): DocumentImportControl =>
  ({
    state: {
      phase: 'preview',
      fileName: 'resume.pdf',
      completedPages: 5,
      totalPages: 5,
      canReRecognizePages,
    } as DocumentImportViewState,
    onRequestOcrPages,
  }) as unknown as DocumentImportControl;

describe('共享文档状态的按页重识别入口', () => {
  it('把用户输入的原始页范围交给 Application，不在 UI 解析', () => {
    const onRequestOcrPages = vi.fn();
    render(
      <DocumentImportStatus
        control={makeControl(true, onRequestOcrPages)}
        text={text}
      />
    );
    const rawRange = ' 4,2-3,2 ';

    fireEvent.change(
      screen.getByRole('textbox', { name: 'Pages to re-recognize' }),
      { target: { value: rawRange } }
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Recognize selected pages' })
    );

    expect(onRequestOcrPages).toHaveBeenCalledExactlyOnceWith(rawRange);
  });

  it('恢复态没有可用原始输入时不显示按页重识别入口', () => {
    render(<DocumentImportStatus control={makeControl(false)} text={text} />);

    expect(
      screen.queryByRole('textbox', { name: 'Pages to re-recognize' })
    ).not.toBeInTheDocument();
  });
});
