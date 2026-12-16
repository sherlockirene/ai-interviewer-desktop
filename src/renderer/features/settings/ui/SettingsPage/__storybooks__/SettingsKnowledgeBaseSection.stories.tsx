// Storybook stories for SettingsKnowledgeBaseSection.
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { KnowledgeDocumentImportControl } from 'renderer/application/domain/documents/knowledgeImportViewTypes';
import type {
  KnowledgeImportJob,
  KnowledgeImportMetrics,
} from 'shared/documents/knowledgeImportTypes';
import { expect, userEvent, within } from 'storybook/test';
import { KNOWLEDGE_IMPORT_PANEL_STORY_TEXT } from '../sections/common/ui/__storybooks__/knowledgeImportPanelStoryText';

import { SettingsKnowledgeBaseSection } from '../sections/common/ui/SettingsKnowledgeBaseSection';

const meta = {
  title: 'Components/SettingsPage/KnowledgeBaseSection',
  component: SettingsKnowledgeBaseSection,
  tags: ['autodocs'],
  decorators: [
    Story => (
      <div className="settings-workspace">
        <div className="settings-workspace-content">
          <Story />
        </div>
      </div>
    ),
  ],
  args: {
    text: {
      heading: 'Knowledge Bases',
      description: 'Manage long-term memory libraries.',
      listHeading: 'Available knowledge bases',
      listHelper: 'Interview knowledge base is always available.',
      nameLabel: 'Name',
      sourceLabel: 'Source',
      searchLabel: 'Use for search',
      deleteLabel: 'Remove',
      importHeading: 'Import into a knowledge base',
      importHelper: 'Add files to one new or existing knowledge base.',
      importNameLabel: 'Knowledge base name',
      importNamePlaceholder: 'e.g. React notes',
      importButtonLabel: 'Select file to import',
      startImportLabel: 'Start import',
      embeddingColumn: 'Embedding Model',
      legacyLabel: '(Legacy)',
      mismatchTooltip:
        'This knowledge base was created with a different provider. Switch back to the corresponding model.',
      documentsSummary: (count, characters, chunks) =>
        `${count} documents · ${characters} characters · ${chunks} chunks`,
      expandDocuments: 'Show file details',
      collapseDocuments: 'Hide file details',
      documentStats: {
        processingHeading: 'Processing time',
        pages: count => `${count} pages`,
        fileSize: size => size,
        ocrPages: count => `${count} OCR pages`,
        parse: duration => `Parsing ${duration} ms`,
        ocr: duration => `OCR ${duration} ms`,
        chunking: duration => `Chunking ${duration} ms`,
        embedding: duration => `Embedding ${duration} ms`,
        collectionInitialization: duration =>
          `Collection initialization ${duration} ms`,
        qdrant: duration => `Qdrant write ${duration} ms`,
        indexing: duration => `Indexing ${duration} ms`,
        embeddingUsage: summary => `Embedding usage: ${summary}`,
        embeddingUsageUnavailable: 'Usage not reported by provider',
        historyUnavailable: 'Historical timings unavailable',
      },
    },
    knowledgeBases: [
      {
        id: 'interview',
        name: 'Interview Knowledge Base',
        description: 'Interview summaries',
        sourceLabel: 'Interview',
        searchEnabled: true,
        isDefault: true,
        embeddingModelLabel: 'Ollama (nomic-embed-text)',
      },
      {
        id: 'kb-file',
        name: 'React Notes',
        description: 'React basics',
        sourceLabel: 'Imported file',
        searchEnabled: true,
        isDefault: false,
        embeddingModelLabel: 'OpenAI (text-embedding-3-small)',
        canAppend: true,
      },
      {
        id: 'kb-legacy',
        name: 'Legacy KB',
        description: 'Old knowledge base',
        sourceLabel: 'Imported file',
        searchEnabled: true,
        isDefault: false,
        embeddingModelLabel: '(Legacy)',
        isMismatched: true,
      },
    ],
    onToggleSearchEnabled: () => undefined,
    onRemoveKnowledgeBase: () => undefined,
    onUpdateKnowledgeBaseName: () => undefined,
    onImportFiles: () => undefined,
    knowledgeImportText: KNOWLEDGE_IMPORT_PANEL_STORY_TEXT,
  },
} satisfies Meta<typeof SettingsKnowledgeBaseSection>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

const importedDocument = (
  /** 中文：导入文件的展示名称。 */
  name: string,
  /** 中文：从文件中抽取的正文。 */
  text: string,
  /** 中文：文件级持久化身份。 */
  id: string,
  /** 中文：Storybook 展示的单文件真实指标样例。 */
  metrics: KnowledgeImportMetrics
): KnowledgeImportJob => ({
  id,
  knowledgeBaseId: 'kb-cpp',
  targetRevision: 1,
  documentVersion: id,
  document: {
    id,
    text,
    source: {
      name,
      mimeType: 'text/markdown',
      format: 'md',
      byteLength: metrics.fileByteLength ?? 0,
    },
    warnings: [],
    completeness: 'complete',
    pages: Array.from({ length: metrics.pageCount ?? 1 }, (_, index) => {
      const pageNumber = index + 1;
      const method = pageNumber <= (metrics.ocrPageCount ?? 0) ? 'ocr' : 'pdf';
      return {
        pageNumber,
        text: pageNumber === 1 ? text : '',
        status: 'text' as const,
        method,
        blocks: [
          {
            id: `${id}-block-${pageNumber}`,
            pageNumber,
            text: pageNumber === 1 ? text : '',
            method,
          },
        ],
      };
    }),
  },
  embedding: {
    collectionName: 'ai-interviewer-memory-ollama-embeddinggemma-latest',
    maxChunkCharacters: 800,
    route: {
      domain: 'embedding',
      providerId: 'ollama',
      source: 'byok',
      model: 'embeddinggemma:latest',
      baseUrl: 'http://localhost:11434',
      selectionKey: 'embedding:ollama:byok:embeddinggemma:latest',
      fallbackReason: null,
    },
  },
  acceptedPartial: false,
  chunks: Array.from({ length: 2 }, (_, ordinal) => ({
    id: `${id}-chunk-${ordinal}`,
    ordinal,
    text: `${text} ${ordinal}`,
    pageNumber: 1,
    sourceBlockId: `${id}-block`,
    method: 'pdf' as const,
    status: 'acknowledged' as const,
    attempts: 1,
    acknowledgedAt: 10,
  })),
  metrics: {
    ...metrics,
    characterCount: text.length,
    chunkCount: 2,
  },
  status: 'ready',
  revision: 7,
  createdAt: 1,
  updatedAt: 2,
});

const completedImports: KnowledgeDocumentImportControl = {
  state: {
    fileImport: { phase: 'idle' },
    jobs: [
      importedDocument(
        'cpp-memory-model.pdf',
        'C++ memory model and atomics',
        'cpp-memory-model',
        {
          fileByteLength: 18_432,
          pageCount: 12,
          ocrPageCount: 2,
          parseDurationMs: 125,
          ocrDurationMs: 841,
          chunkingDurationMs: 8,
          embeddingDurationMs: 532,
          collectionInitializationDurationMs: 26,
          qdrantWriteDurationMs: 74,
          indexingDurationMs: 641,
        }
      ),
      importedDocument(
        'cpp-concurrency.md',
        'Concurrency, mutexes and lock-free code',
        'cpp-concurrency',
        {
          fileByteLength: 7_168,
          pageCount: 1,
          ocrPageCount: 0,
          parseDurationMs: 24,
          ocrDurationMs: 0,
          chunkingDurationMs: 5,
          embeddingDurationMs: 247,
          collectionInitializationDurationMs: 0,
          qdrantWriteDurationMs: 38,
          indexingDurationMs: 296,
        }
      ),
    ],
    items: [],
  },
  begin: () => undefined,
  beginBatch: () => undefined,
  continueOcr: () => undefined,
  pauseFile: () => undefined,
  resumeFile: () => undefined,
  requestOcrPages: () => undefined,
  retryFile: () => undefined,
  acceptPartial: () => undefined,
  cancelFile: () => undefined,
  removeFile: () => undefined,
  confirm: () => undefined,
  openPreview: () => undefined,
  retryJob: () => undefined,
  pauseJob: () => undefined,
  resumeJob: () => undefined,
  cancelJob: () => undefined,
  removeKnowledgeBase: () => undefined,
};

export const MultipleImportedFiles: Story = {
  args: {
    ...meta.args,
    progressiveDisclosure: false,
    knowledgeBases: [
      {
        id: 'kb-cpp',
        name: 'C++ Interview Prep',
        sourceLabel: 'Imported file',
        searchEnabled: true,
        isDefault: false,
        embeddingModelLabel: 'Ollama (embeddinggemma:latest)',
        canAppend: true,
      },
    ],
    knowledgeImport: completedImports,
  },
};

/** 中文：在同一设置区展示独立知识库卡片与新建目标的多文件批次。 */
export const BatchImportToOneNewLibrary: Story = {
  args: {
    ...meta.args,
    progressiveDisclosure: false,
    knowledgeBases: [
      {
        id: 'interview',
        name: 'Interview Knowledge Base',
        sourceLabel: 'Interview',
        searchEnabled: true,
        isDefault: true,
        embeddingModelLabel: 'Ollama (nomic-embed-text)',
      },
      {
        id: 'kb-cpp',
        name: 'C++ Interview Prep',
        sourceLabel: 'Imported file',
        searchEnabled: true,
        isDefault: false,
        embeddingModelLabel: 'Ollama (embeddinggemma:latest)',
        canAppend: true,
      },
    ],
    knowledgeImport: completedImports,
  },
  play: async ({ canvasElement }) => {
    const input = canvasElement.querySelector('input[type="file"]');
    if (!(input instanceof HTMLInputElement)) throw new Error('Missing file input');
    await userEvent.upload(input, [new File(['C++'], 'cpp-basics.md'), new File(['concurrency'], 'cpp-concurrency.md')]);
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('knowledge-base-import-dropzone')).toBeInTheDocument();
    await expect(canvas.queryByTestId('knowledge-base-import-target')).toBeNull();
  },
};

/** 中文：保留旧 Story 地址，展示新的文件级导入入口。 */
export const BatchImportToExistingLibrary: Story = { ...BatchImportToOneNewLibrary };
