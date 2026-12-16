// 中文：安全视图只投影页类型与进度，不把简历或岗位正文交给页面。
import { describe, expect, it } from 'vitest';
import type { DocumentImportState } from '../documentImportTypes';
import { projectDocumentImportViewState } from '../projectDocumentImportViewState';

describe('projectDocumentImportViewState', () => {
  it('projects page kinds and OCR state without exposing extracted text', () => {
    const privateText = 'PRIVATE_RESUME_CONTENT';
    const state: DocumentImportState = {
      phase: 'waiting_ocr',
      fileName: 'mixed-three-page.pdf',
      document: {
        id: 'document-id',
        text: privateText,
        pages: [
          {
            pageNumber: 1,
            text: privateText,
            method: 'pdf',
            status: 'text',
            blocks: [],
          },
          {
            pageNumber: 2,
            text: '原有文字',
            method: 'pdf',
            status: 'needs_ocr',
            blocks: [],
          },
          {
            pageNumber: 3,
            text: '',
            method: 'pdf',
            status: 'blank',
            blocks: [],
          },
        ],
        source: {
          name: 'mixed-three-page.pdf',
          format: 'pdf',
          mimeType: 'application/pdf',
          byteLength: 100,
        },
        warnings: [{ reason: 'document_layout_approximate', pageNumber: 1 }],
        completeness: 'needs_ocr',
      },
      ocrSource: 'byok',
      ocrProviderName: 'aliyun',
      ocrModelName: 'qwen-ocr',
    };

    const viewState = projectDocumentImportViewState(state);

    expect(viewState.pages).toEqual([
      { pageNumber: 1, kind: 'text', status: 'complete' },
      { pageNumber: 2, kind: 'mixed', status: 'pending' },
      { pageNumber: 3, kind: 'blank', status: 'skipped' },
    ]);
    expect(viewState).toMatchObject({
      layoutWarningPages: [1],
      ocrSource: 'byok',
      ocrProviderName: 'aliyun',
      ocrModelName: 'qwen-ocr',
    });
    expect(viewState).not.toHaveProperty('document');
    expect(JSON.stringify(viewState)).not.toContain(privateText);
  });

  it('marks only OCR pages listed as failed', () => {
    const state: DocumentImportState = {
      phase: 'partial',
      failedPages: [2],
      document: {
        id: 'document-id',
        text: '',
        pages: [
          { pageNumber: 1, text: '', method: 'pdf', status: 'needs_ocr', blocks: [] },
          { pageNumber: 2, text: '', method: 'pdf', status: 'needs_ocr', blocks: [] },
        ],
        source: {
          name: 'scan.pdf',
          format: 'pdf',
          mimeType: 'application/pdf',
          byteLength: 100,
        },
        warnings: [],
        completeness: 'needs_ocr',
      },
    };

    expect(projectDocumentImportViewState(state).pages).toEqual([
      { pageNumber: 1, kind: 'scan', status: 'pending' },
      { pageNumber: 2, kind: 'scan', status: 'failed' },
    ]);
  });
});
