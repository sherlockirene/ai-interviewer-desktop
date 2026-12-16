// @vitest-environment jsdom
// 中文：共享文件任务卡片展示真实状态，并只转发 Application 动作。
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DocumentImportControl } from '../documentImportTypes';
import type { DocumentImportPageSummary } from '../documentImportTypes';
import type { DocumentImportStatusText } from '../DocumentImportStatus';
import { DocumentImportStatus } from '../DocumentImportStatus';

afterEach(() => cleanup());

const text = {
  phase: {
    idle: 'Ready',
    validating: 'Checking file',
    parsing: 'Reading document',
    waiting_ocr: 'Waiting for OCR',
    ocr: 'Recognizing pages',
    preview: 'Ready to use',
    partial: 'Some pages need attention',
    failed: 'Import failed',
    cancelled: 'Import cancelled',
    paused: 'Paused',
  },
  pages: (completed: number, total: number) => `${completed} / ${total} pages`,
  failedPages: (pages: number[]) => `Failed pages: ${pages.join(', ')}`,
  layoutWarning: (pages: number[]) => `Review reading order: ${pages.join(', ')}`,
  layoutWarningMany: (count: number) => `${count} mixed pages need review`,
  ocrRoute: (provider: string, source: string) => `${provider} · ${source}`,
  ocrConfigure: 'Select OCR before continuing.',
  pausedDescription: {
    parsing: 'Parsing will restart when resumed.',
    ocr: 'OCR will continue with remaining pages.',
  },
  source: { local: 'Local', byok: 'BYOK', server: 'Server' },
  pageDetails: {
    heading: 'Page analysis',
    kind: { text: 'Text page', scan: 'Scanned page', mixed: 'Text and images', blank: 'Blank page' },
    status: {
      complete: 'Text extracted',
      pending: 'Needs OCR',
      processing: 'Recognizing',
      failed: 'Failed',
      skipped: 'Skipped',
    },
    pageNumber: (page: number) => String(page).padStart(2, '0'),
    target: (pages: number[]) => `Page ${pages.join(', ')}`,
    modelLabel: 'Model',
    modelUnavailable: 'Not selected',
    confirmOcr: (pages: number[]) =>
      `Confirm and recognize page ${pages.join(', ')}`,
    startOcr: (pages: number[]) => `Recognize page ${pages.join(', ')}`,
    targetMany: (count: number) => `${count} pages need OCR`,
    confirmOcrMany: (count: number) => `Confirm and recognize ${count} pages`,
    startOcrMany: (count: number) => `Recognize ${count} pages`,
    consent: {
      local: 'Runs offline on this device.',
      byok: 'The selected service may charge for the image.',
      server: 'Uses the account price for the image.',
    },
    processingSummary: 'Recognizing scanned pages.',
  },
  cancel: 'Cancel import',
  pause: 'Pause',
  pausing: 'Pausing…',
  resume: 'Resume',
  remove: 'Remove file',
  retry: 'Retry',
  acceptPartial: 'Accept partial result',
  continueOcr: 'Continue OCR',
  encoding: 'Text encoding',
  utf8: 'UTF-8',
  gb18030: 'GB18030',
} as unknown as DocumentImportStatusText;

const asControl = (control: unknown): DocumentImportControl =>
  control as DocumentImportControl;

describe('共享文件导入卡片', () => {
  it('混合页失败后的接受操作使用统一次要按钮并转发动作', () => {
    const onAcceptPartial = vi.fn();
    render(<DocumentImportStatus text={text} control={asControl({
      state: { phase: 'partial', fileName: 'mixed.pdf', failedPages: [1] }, onAcceptPartial,
    })} />);
    const action = screen.getByRole('button', { name: 'Accept partial result' });
    expect(action).toHaveClass('utility-action--secondary');
    fireEvent.click(action);
    expect(onAcceptPartial).toHaveBeenCalledOnce();
  });
  it('提示用户检查混合页可能不准确的阅读顺序', () => {
    render(<DocumentImportStatus text={text} control={asControl({
      state: { phase: 'preview', fileName: 'mixed.pdf', layoutWarningPages: [1, 3] },
    })} />);
    expect(screen.getByText('Review reading order: 1, 3')).toBeInTheDocument();
  });
  it('多页混合内容先显示数量，展开后可查看具体页码', () => {
    render(<DocumentImportStatus text={text} control={asControl({
      state: { phase: 'preview', fileName: 'long.pdf', layoutWarningPages: [1, 3, 5, 7, 9, 11, 13, 15] },
    })} />);
    const summary = screen.getByText('8 mixed pages need review');
    expect(summary.closest('details')).not.toHaveAttribute('open');
    fireEvent.click(summary);
    expect(summary.closest('details')).toHaveAttribute('open');
    expect(screen.getByText('Review reading order: 1, 3, 5, 7, 9, 11, 13, 15')).toBeVisible();
  });
  it('混合页应显示类型并包含在待确认识别页中', () => {
    render(<DocumentImportStatus text={text} control={asControl({
      state: { phase: 'waiting_ocr', fileName: 'mixed.pdf', ocrSource: 'server', pages: [{ pageNumber: 1, kind: 'mixed', status: 'pending' }] },
      onContinueOcr: vi.fn(),
    })} />);
    expect(screen.getByText('Text and images')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirm and recognize page 1' })).toBeInTheDocument();
  });
  it('按页重识别的进度只统计本轮选中的页面', () => {
    const pages: DocumentImportPageSummary[] = [
      { pageNumber: 1, kind: 'scan', status: 'complete' },
      { pageNumber: 4, kind: 'scan', status: 'pending' },
      { pageNumber: 8, kind: 'scan', status: 'pending' },
    ];
    render(<DocumentImportStatus text={text} control={asControl({
      state: { phase: 'ocr', fileName: 'long.pdf', pages, ocrTargetPages: [4, 8] },
    })} />);
    expect(screen.getByText('0 / 2 pages')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Recognizing pages' })).toHaveAttribute('aria-valuenow', '0');
  });

  it('识别扫描页时显示真实已完成页数', () => {
    const pages: DocumentImportPageSummary[] = [
      { pageNumber: 1, kind: 'text', status: 'complete' },
      { pageNumber: 2, kind: 'scan', status: 'complete' },
      { pageNumber: 3, kind: 'scan', status: 'pending' },
    ];
    render(<DocumentImportStatus text={text} control={asControl({
      state: { phase: 'ocr', fileName: 'long.pdf', pages },
    })} />);
    expect(screen.getByText('1 / 2 pages')).toBeInTheDocument();
    expect(screen.getByText('Recognizing · #03')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Recognizing pages' })).toHaveAttribute('aria-valuenow', '50');
  });

  it('长文档的页清单可滚动，并以页数概括待确认 OCR 范围', () => {
    const pages: DocumentImportPageSummary[] = Array.from({ length: 48 }, (_, index) => ({
      pageNumber: index + 1,
      kind: index % 2 ? 'scan' : 'text',
      status: index % 2 ? 'pending' : 'complete',
    }));
    const onContinueOcr = vi.fn();
    render(<DocumentImportStatus text={text} control={asControl({
      state: { phase: 'waiting_ocr', fileName: 'long.pdf', pages,
        ocrSource: 'server', ocrProviderName: 'OCR', ocrModelName: 'model' },
      onContinueOcr,
    })} />);

    expect(screen.getByRole('list', { name: 'Page analysis' })).toHaveClass('overflow-y-auto');
    expect(screen.getByText('48')).toBeInTheDocument();
    expect(screen.getByText('24 pages need OCR')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm and recognize 24 pages' }));
    expect(onContinueOcr).toHaveBeenCalledOnce();
  });

  it('shows page-level parsing, the selected model, and explicit OCR consent', () => {
    const onContinueOcr = vi.fn();
    const pages: DocumentImportPageSummary[] = [
      { pageNumber: 1, kind: 'text', status: 'complete' },
      { pageNumber: 2, kind: 'scan', status: 'pending' },
      { pageNumber: 3, kind: 'blank', status: 'skipped' },
    ];
    render(
      <DocumentImportStatus
        text={text}
        control={asControl({
          state: {
            phase: 'waiting_ocr',
            fileName: 'mixed-three-page.pdf',
            completedPages: 2,
            totalPages: 3,
            pages,
            ocrSource: 'byok',
            ocrProviderName: 'aliyun',
            ocrModelName: 'qwen-ocr',
          },
          onContinueOcr,
        })}
      />
    );

    expect(screen.getByText('Page analysis')).toBeInTheDocument();
    expect(screen.getByText('01')).toBeInTheDocument();
    expect(screen.getByText('02')).toBeInTheDocument();
    expect(screen.getByText('03')).toBeInTheDocument();
    expect(screen.getByText('Text extracted')).toBeInTheDocument();
    expect(screen.getByText('Needs OCR')).toBeInTheDocument();
    expect(screen.getByText('Skipped')).toBeInTheDocument();
    expect(screen.getByText('Page 2')).toBeInTheDocument();
    expect(screen.getByText(/qwen-ocr/)).toBeInTheDocument();
    expect(
      screen.getByText('The selected service may charge for the image.')
    ).toBeInTheDocument();
    expect(screen.queryByText('2 / 3 pages')).not.toBeInTheDocument();
    const confirmationButton = screen.getByRole('button', {
      name: 'Confirm and recognize page 2',
    });
    expect(confirmationButton).toHaveClass(
      'text-[var(--ui-action-foreground)]'
    );
    fireEvent.click(confirmationButton);
    expect(onContinueOcr).toHaveBeenCalledOnce();
  });

  it('未选择 OCR 服务时不显示本地处理的隐私说明', () => {
    const pages: DocumentImportPageSummary[] = [
      { pageNumber: 1, kind: 'text', status: 'complete' },
      { pageNumber: 2, kind: 'scan', status: 'pending' },
    ];
    render(
      <DocumentImportStatus
        text={text}
        control={asControl({
          state: {
            phase: 'waiting_ocr',
            fileName: 'unconfigured.pdf',
            pages,
          },
        })}
      />
    );

    expect(screen.getByText('Select OCR before continuing.')).toBeInTheDocument();
    expect(
      screen.queryByText('Runs offline on this device.')
    ).not.toBeInTheDocument();
  });

  it('为解析显示文件类型和不定进度，并转发暂停与移除动作', () => {
    const onPauseImport = vi.fn();
    const onRemoveImport = vi.fn();
    render(
      <DocumentImportStatus
        text={text}
        control={asControl({
          state: { phase: 'parsing', fileName: 'resume.pdf' },
          onPauseImport,
          onRemoveImport,
        })}
      />
    );

    expect(screen.getByTestId('document-file-card')).toBeInTheDocument();
    expect(screen.getByText('PDF')).toBeInTheDocument();
    const progress = screen.getByRole('progressbar', {
      name: 'Reading document',
    });
    expect(progress).not.toHaveAttribute('aria-valuenow');
    expect(progress.firstElementChild).not.toHaveClass(/animate-pulse/);
    expect(progress.firstElementChild).toHaveClass(
      'motion-safe:animate-[document-progress-sweep_1.6s_ease-in-out_infinite]'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove file' }));
    expect(onPauseImport).toHaveBeenCalledOnce();
    expect(onRemoveImport).toHaveBeenCalledOnce();
  });

  it('只按已完成页数显示 OCR 进度并在暂停态提供恢复', () => {
    const onResumeImport = vi.fn();
    render(
      <DocumentImportStatus
        text={text}
        control={asControl({
          state: {
            phase: 'paused',
            pausedStage: 'ocr',
            fileName: 'scan.pdf',
            completedPages: 2,
            totalPages: 5,
          },
          onResumeImport,
        })}
      />
    );

    expect(
      screen.getByRole('progressbar', { name: 'Recognizing pages' })
    ).toHaveAttribute('aria-valuenow', '40');
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    expect(onResumeImport).toHaveBeenCalledOnce();
  });
});
