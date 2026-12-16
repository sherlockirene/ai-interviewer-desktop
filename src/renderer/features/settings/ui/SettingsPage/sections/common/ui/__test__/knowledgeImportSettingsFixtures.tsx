// 中文：知识导入设置 UI 测试的确定性文本、状态和组件装配夹具。
import { render } from '@testing-library/react';
import { vi } from 'vitest';
import { knowledgePrepareFixture } from 'shared/documents/__test__/knowledgeImportFixtures';
import type { KnowledgeImportJob } from 'shared/documents/knowledgeImportTypes';
import type { KnowledgeDocumentImportControl } from
  'renderer/application/domain/documents/knowledgeImportViewTypes';
import {
  SettingsKnowledgeBaseSection,
  type SettingsKnowledgeBaseSectionProps,
} from '../SettingsKnowledgeBaseSection';
import type { KnowledgeImportPanelText } from '../KnowledgeImportPanel';

export const settingsKnowledgeBaseText: SettingsKnowledgeBaseSectionProps['text'] = {
  heading: 'Knowledge Base',
  description: 'Manage memory',
  listHeading: 'Available knowledge bases',
  listHelper: 'Choose searchable bases',
  nameLabel: 'Name',
  sourceLabel: 'Source',
  searchLabel: 'Use for search',
  deleteLabel: 'Delete',
  importHeading: 'Import',
  importHelper: 'Add files to one new or existing knowledge base.',
  importNameLabel: 'Knowledge base name',
  importNamePlaceholder: 'Name',
  startImportLabel: 'Start import',
  importButtonLabel: 'Choose file and import',
  embeddingColumn: 'Embedding Model',
  legacyLabel: '(Legacy)',
  mismatchTooltip: 'Switch to the corresponding model.',
  documentsSummary: (count, characters, chunks) =>
    `${count} documents · ${characters} characters · ${chunks} chunks`,
  expandDocuments: 'Show imported files',
  collapseDocuments: 'Hide imported files',
  documentStats: {
    processingHeading: 'Processing time',
    pages: count => `${count} pages`,
    fileSize: size => size,
    ocrPages: count => `${count} OCR pages`,
    parse: duration => `${duration} ms parse`,
    ocr: duration => `${duration} ms OCR`,
    chunking: duration => `${duration} ms chunking`,
    embedding: duration => `${duration} ms embedding`,
    collectionInitialization: duration => `${duration} ms collection init`,
    qdrant: duration => `${duration} ms Qdrant`,
    indexing: duration => `${duration} ms indexing`,
    embeddingUsage: summary => `Embedding usage: ${summary}`,
    embeddingUsageUnavailable: 'Embedding usage not reported by provider',
    historyUnavailable: 'Historical metrics unavailable',
  },
};

export const knowledgeImportText: KnowledgeImportPanelText = {
  file: {
    dropzone: 'Drop a document here. ',
    clickUpload: 'Choose a file',
    replaceFile: 'Choose another file',
    supportedFormats: 'PDF, DOCX, TXT, Markdown, or image',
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
    layoutWarning: pages => `Review content and reading order: ${pages.join(', ')}`,
    ocrRoute: (provider, source) => `${provider} · ${source}`,
    ocrConfigure: 'Select and configure OCR before continuing.',
    pausedDescription: {
      parsing: 'Parsing will restart from the beginning when resumed.',
      ocr: 'OCR will continue from the next page when resumed.',
    },
    source: { local: 'Local', byok: 'BYOK', server: 'Server' },
    cancel: 'Cancel parsing',
    pause: 'Pause',
    pausing: 'Pausing…',
    resume: 'Resume',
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
    billingNotice: 'Selected services may charge for indexing.',
    batchOcr: 'Confirm OCR for waiting files',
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
      ready: 'Ready',
      failed: 'Indexing failed',
      cancelled: 'Indexing cancelled',
      interrupted: 'Interrupted',
    },
    progress: (acknowledged, total) =>
      `${acknowledged} / ${total} chunks confirmed`,
    retry: 'Retry failed chunks',
    pause: 'Pause indexing',
    resume: 'Resume indexing',
    cancel: 'Cancel indexing',
  },
};

export const makeJob = (
  status: KnowledgeImportJob['status'],
  chunkStatuses: KnowledgeImportJob['chunks'][number]['status'][] = []
): KnowledgeImportJob => {
  const input = knowledgePrepareFixture();
  return {
    ...input,
    documentVersion: input.document.id,
    acceptedPartial: false,
    chunks: chunkStatuses.map((chunkStatus, ordinal) => ({
      id: `chunk-${ordinal}`,
      ordinal,
      text: `Chunk ${ordinal + 1}`,
      pageNumber: ordinal + 1,
      sourceBlockId: `block-${ordinal + 1}`,
      method: 'pdf',
      status: chunkStatus,
      attempts: chunkStatus === 'pending' ? 0 : 1,
      ...(chunkStatus === 'acknowledged' ? { acknowledgedAt: 1 } : {}),
    })),
    status,
    revision: 0,
    createdAt: 1,
    updatedAt: 1,
  };
};

export const makeControl = (
  overrides: Partial<KnowledgeDocumentImportControl> = {}
): KnowledgeDocumentImportControl => ({
  state: { fileImport: { phase: 'idle' }, jobs: [] },
  begin: vi.fn(),
  beginBatch: vi.fn(),
  continueOcr: vi.fn(),
  requestOcrPages: vi.fn(),
  retryFile: vi.fn(),
  acceptPartial: vi.fn(),
  pauseFile: vi.fn(),
  resumeFile: vi.fn(),
  cancelFile: vi.fn(),
  removeFile: vi.fn(),
  confirm: vi.fn(),
  openPreview: vi.fn(),
  retryJob: vi.fn(),
  pauseJob: vi.fn(),
  resumeJob: vi.fn(),
  cancelJob: vi.fn(),
  removeKnowledgeBase: vi.fn(),
  ...overrides,
});

export const renderSettings = (
  knowledgeImport = makeControl(),
  knowledgeBases: SettingsKnowledgeBaseSectionProps['knowledgeBases'] = []
) => {
  const props: SettingsKnowledgeBaseSectionProps = {
    text: settingsKnowledgeBaseText,
    knowledgeBases,
    onToggleSearchEnabled: vi.fn(),
    onRemoveKnowledgeBase: vi.fn(),
    onUpdateKnowledgeBaseName: vi.fn(),
    onImportFiles: input => knowledgeImport.beginBatch(input),
    knowledgeImport,
    knowledgeImportText,
  };
  return { ...render(<SettingsKnowledgeBaseSection {...props} />), knowledgeImport };
};
