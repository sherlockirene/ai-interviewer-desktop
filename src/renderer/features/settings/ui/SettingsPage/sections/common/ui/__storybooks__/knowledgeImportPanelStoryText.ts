// 中文：Storybook 中统一的英文知识文档导入展示文案。
import type { KnowledgeImportPanelProps } from '../KnowledgeImportPanel';

export const KNOWLEDGE_IMPORT_PANEL_STORY_TEXT: KnowledgeImportPanelProps['text'] =
  {
    file: {
      dropzone: 'Drop files here, or',
      clickUpload: 'choose files',
      replaceFile: 'choose another file',
      supportedFormats:
        'PDF, DOCX, TXT, Markdown, PNG, or JPEG. Convert legacy DOC files first.',
    },
    status: {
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
        paused: 'Paused',
      },
      pages: (completed, total) => `${completed} / ${total} pages`,
      failedPages: pages => `Failed pages: ${pages.join(', ')}`,
      ocrRoute: (provider, source) => `${provider} · ${source}`,
      ocrConfigure: 'Select and configure OCR before continuing.',
      pausedDescription: {
        parsing: 'Continuing restarts parsing from the beginning.',
        ocr: 'Continuing recognizes only the remaining pages.',
      },
      source: { local: 'Local', byok: 'BYOK', server: 'Server' },
      pageDetails: {
        heading: 'Page analysis',
        kind: {
          text: 'Text page',
          scan: 'Scanned page',
          blank: 'Blank page',
        },
        status: {
          complete: 'Text extracted',
          pending: 'Needs OCR',
          processing: 'Recognizing',
          failed: 'Failed',
          skipped: 'Skipped',
        },
        pageNumber: page => String(page).padStart(2, '0'),
        target: pages => `OCR target · page ${pages.join(', ')}`,
        targetMany: count => `${count} pages need OCR`,
        modelLabel: 'Model',
        modelUnavailable: 'Not selected',
        confirmOcr: pages => `Confirm and recognize page ${pages.join(', ')}`,
        confirmOcrMany: count => `Confirm and recognize ${count} pages`,
        startOcr: pages => `Recognize page ${pages.join(', ')}`,
        startOcrMany: count => `Recognize ${count} pages`,
        consent: {
          local: 'Runs offline on this device. The page is not uploaded.',
          byok: 'Confirmation sends scanned pages to the selected provider; provider charges may apply.',
          server:
            'Confirmation sends scanned pages to the platform service and charges your account.',
        },
        processingSummary:
          'Recognizing only the scanned pages that still need OCR.',
      },
      cancel: 'Cancel parsing',
      pausing: 'Pausing after this page…',
      pause: 'Pause import',
      resume: 'Resume import',
      remove: 'Remove file',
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
    },
    preview: {
      heading: 'Document preview',
      expand: 'Show full text',
      collapse: 'Hide full text',
      confirm: 'Confirm and index',
      modelUnavailable: 'Embedding model unavailable',
      characters: count => `${count} characters`,
    },
    destination: {
      label: 'Import destination',
      newKnowledgeBase: 'Create one knowledge base for this batch',
      targetLabel: 'Target knowledge base',
      selectedFilesHeading: 'Selected files',
      queueHeading: 'Import progress',
      defaultKnowledgeBaseName: 'Imported documents',
    },
    job: {
      status: {
        awaiting_confirmation: 'Awaiting confirmation',
        indexing: 'Indexing',
        paused: 'Paused',
        ready: 'Searchable',
        failed: 'Indexing failed',
        cancelled: 'Indexing cancelled',
        interrupted: 'Interrupted, retry available',
      },
      progress: (acknowledged, total) =>
        `${acknowledged} / ${total} chunks confirmed`,
      retry: 'Retry failed chunks',
      pause: 'Pause indexing',
      resume: 'Resume indexing',
      cancel: 'Cancel indexing',
    },
  };
