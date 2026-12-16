// 中文：展示知识文件导入的正常、处理中、预览和失败恢复状态。
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { KnowledgeDocumentImportControl } from 'renderer/application/domain/documents/knowledgeImportViewTypes';
import type { KnowledgeImportJob } from 'shared/documents/knowledgeImportTypes';
import type { DocumentExtraction } from 'shared/documents/types';
import { expect, userEvent, within } from 'storybook/test';
import {
  KnowledgeImportPanel,
  type KnowledgeImportPanelProps,
} from '../KnowledgeImportPanel';
import { KNOWLEDGE_IMPORT_PANEL_STORY_TEXT } from './knowledgeImportPanelStoryText';

const text = KNOWLEDGE_IMPORT_PANEL_STORY_TEXT;

const form: KnowledgeImportPanelProps['form'] = {
  heading: 'Import into a knowledge base',
  helper: 'Choose files, then add the batch to one new or existing library.',
  nameLabel: 'Knowledge base name',
  namePlaceholder: "Optional; we'll name it for you.",
  startImport: 'Start import',
};

const document: DocumentExtraction = {
  id: 'story-document-version',
  text: 'Product architecture notes\n\nA short overview of the system.',
  source: {
    name: 'product-notes.pdf',
    mimeType: 'application/pdf',
    format: 'pdf',
    byteLength: 1024,
  },
  warnings: [],
  completeness: 'complete',
  pages: [
    {
      pageNumber: 1,
      text: 'Product architecture notes',
      status: 'text',
      method: 'pdf',
      blocks: [
        {
          id: 'story-block-1',
          pageNumber: 1,
          text: 'Product architecture notes',
          method: 'pdf',
        },
      ],
    },
  ],
};

const job = (
  status: KnowledgeImportJob['status'],
  chunkStatuses: KnowledgeImportJob['chunks'][number]['status'][]
): KnowledgeImportJob => ({
  id: 'story-import-job',
  knowledgeBaseId: 'story-knowledge-base',
  targetRevision: 1,
  documentVersion: document.id,
  document,
  embedding: {
    collectionName: 'story-embedding-collection',
    maxChunkCharacters: 800,
    route: {
      domain: 'embedding',
      providerId: 'openai',
      source: 'byok',
      model: 'text-embedding-3-small',
      baseUrl: 'https://api.openai.com/v1',
      selectionKey: 'embedding:openai:byok:text-embedding-3-small',
      fallbackReason: null,
    },
  },
  acceptedPartial: false,
  chunks: chunkStatuses.map((chunkStatus, ordinal) => ({
    id: `story-chunk-${ordinal}`,
    ordinal,
    text: `Product note chunk ${ordinal + 1}`,
    pageNumber: 1,
    sourceBlockId: 'story-block-1',
    method: 'pdf',
    status: chunkStatus,
    attempts: chunkStatus === 'pending' ? 0 : 1,
    ...(chunkStatus === 'acknowledged' ? { acknowledgedAt: 1 } : {}),
  })),
  status,
  revision: 1,
  createdAt: 1,
  updatedAt: 2,
});

const createControl = (
  state: KnowledgeDocumentImportControl['state']
): KnowledgeDocumentImportControl => ({
  state,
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
});

const createProps = (
  control: KnowledgeDocumentImportControl
): KnowledgeImportPanelProps => ({
  text,
  control,
  form,
  knowledgeBases: [{ id: 'story-existing-base', name: 'Existing notes' }],
  onImportFiles: () => undefined,
});

const meta = {
  title: 'Components/SettingsPage/KnowledgeImportPanel',
  component: KnowledgeImportPanel,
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
} satisfies Meta<typeof KnowledgeImportPanel>;

export default meta;

type Story = StoryObj<typeof meta>;

/** 中文：演示同一批文件先选目标，再统一开始文件级解析与入库。 */
const stageExampleBatch = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  const input = canvasElement.querySelector('input[type="file"]');
  if (!(input instanceof HTMLInputElement)) {
    throw new Error('Knowledge import file input was not rendered.');
  }
  await userEvent.upload(input, [
    new File(['C++ interview notes'], 'cpp-interview-notes.pdf', {
      type: 'application/pdf',
    }),
    new File(['Project stories'], 'project-stories.md', {
      type: 'text/markdown',
    }),
  ]);
  await expect(canvas.getByTestId('knowledge-base-import-dropzone')).toBeInTheDocument();
  await expect(canvas.queryByTestId('knowledge-base-import-target')).toBeNull();
};

export const Idle: Story = {
  args: {
    ...createProps(createControl({ fileImport: { phase: 'idle' }, jobs: [] })),
  },
};

/** 中文：多个已选文件统一创建一个新知识库，目标控件位于文件清单之后。 */
export const BatchCreatesOneKnowledgeBase: Story = {
  args: {
    ...createProps(createControl({ fileImport: { phase: 'idle' }, jobs: [] })),
  },
  play: async ({ canvasElement }) => stageExampleBatch(canvasElement),
};

/** 中文：相同批次可一次性选择已有库作为所有文件的共同目标。 */
export const BatchAddsToExistingKnowledgeBase: Story = {
  args: {
    ...createProps(createControl({ fileImport: { phase: 'idle' }, jobs: [] })),
  },
  play: async ({ canvasElement }) => {
    await stageExampleBatch(canvasElement);
  },
};

export const Parsing: Story = {
  args: {
    ...createProps(
      createControl({
        fileImport: {
          phase: 'parsing',
          fileName: 'product-notes.pdf',
        },
        jobs: [],
      })
    ),
  },
};

export const MultipleFilesQueued: Story = {
  args: {
    ...createProps(
      createControl({
        fileImport: { phase: 'idle' },
        jobs: [],
        items: [
          {
            id: 'story-pending-preview',
            fileName: 'product-notes.pdf',
            knowledgeBaseId: 'kb-batch',
            knowledgeBaseName: 'Product Notes',
            fileImport: { phase: 'preview', fileName: 'product-notes.pdf' },
            preview: {
              name: 'Product Notes',
              documentId: document.id,
              text: document.text,
              source: 'BYOK',
              model: 'text-embedding-3-small',
              characters: document.text.length,
            },
            job: {
              ...job('awaiting_confirmation', ['pending']),
              id: 'story-preview-job',
              knowledgeBaseId: 'kb-batch',
            },
          },
          {
            id: 'story-indexing-file',
            fileName: 'architecture.md',
            knowledgeBaseId: 'kb-batch',
            knowledgeBaseName: 'Product Notes',
            fileImport: { phase: 'idle', fileName: 'architecture.md' },
            job: {
              ...job('indexing', ['acknowledged', 'writing', 'pending']),
              id: 'story-indexing-job',
              knowledgeBaseId: 'kb-batch',
              document: {
                ...document,
                source: {
                  ...document.source,
                  name: 'architecture.md',
                  format: 'md',
                },
              },
            },
          },
        ],
      })
    ),
  },
};

export const WaitingForOcr: Story = {
  args: {
    ...createProps(
      createControl({
        fileImport: {
          phase: 'waiting_ocr',
          fileName: 'scanned-notes.pdf',
          pages: [
            { pageNumber: 1, kind: 'text', status: 'complete' },
            { pageNumber: 2, kind: 'scan', status: 'pending' },
            { pageNumber: 3, kind: 'blank', status: 'skipped' },
          ],
          ocrSource: 'server',
          ocrProviderName: 'Document OCR',
          ocrModelName: 'vision-ocr-v1',
        },
        jobs: [],
      })
    ),
  },
};

export const Preview: Story = {
  args: {
    ...createProps(
      createControl({
        fileImport: {
          phase: 'preview',
          fileName: 'product-notes.pdf',
          canReRecognizePages: true,
        },
        preview: {
          name: 'Product notes',
          text: document.text,
          source: 'BYOK',
          model: 'text-embedding-3-small',
          characters: document.text.length,
        },
        jobs: [job('awaiting_confirmation', ['pending', 'pending'])],
      })
    ),
  },
};

export const Indexing: Story = {
  args: {
    ...createProps(
      createControl({
        fileImport: { phase: 'idle' },
        jobs: [job('indexing', ['acknowledged', 'writing', 'pending'])],
      })
    ),
  },
};

export const IndexingPaused: Story = {
  args: {
    ...createProps(
      createControl({
        fileImport: { phase: 'idle' },
        jobs: [job('paused', ['acknowledged', 'pending', 'pending'])],
      })
    ),
  },
};

export const RecognizingAndPaused: Story = {
  args: {
    ...createProps(
      createControl({
        fileImport: {
          phase: 'paused',
          pausedStage: 'ocr',
          fileName: 'scanned-notes.pdf',
          completedPages: 3,
          totalPages: 8,
          pages: [
            { pageNumber: 1, kind: 'text', status: 'complete' },
            { pageNumber: 2, kind: 'scan', status: 'complete' },
            { pageNumber: 3, kind: 'scan', status: 'pending' },
            { pageNumber: 4, kind: 'blank', status: 'skipped' },
          ],
          ocrSource: 'local',
          ocrProviderName: 'PP-OCR',
          ocrModelName: 'PP-OCRv6 Small',
        },
        jobs: [],
      })
    ),
  },
};

export const FailedAndRetryable: Story = {
  args: {
    ...createProps(
      createControl({
        fileImport: { phase: 'idle' },
        jobs: [job('failed', ['acknowledged', 'failed', 'pending'])],
      })
    ),
  },
};
