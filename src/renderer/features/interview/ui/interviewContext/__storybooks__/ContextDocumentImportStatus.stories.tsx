// 中文：共享文档导入状态条的完整、处理中、恢复与失败展示。
import type { Meta, StoryObj } from '@storybook/react-vite';
import i18n from 'i18n';
import { I18nextProvider } from 'react-i18next';
import { ContextDocumentImportStatus } from '../ContextDocumentImportStatus';

const mixedPages = [
  { pageNumber: 1, kind: 'text' as const, status: 'complete' as const },
  { pageNumber: 2, kind: 'scan' as const, status: 'pending' as const },
  { pageNumber: 3, kind: 'blank' as const, status: 'skipped' as const },
];

const actions = {
  onCancelImport: () => undefined,
  onRetryImport: () => undefined,
  onAcceptPartial: () => undefined,
  onContinueOcr: () => undefined,
  onEncodingChange: () => undefined,
};

const meta = {
  title: 'Renderer/Components/InterviewContext/DocumentImportStatus',
  component: ContextDocumentImportStatus,
  tags: ['autodocs'],
  loaders: [
    async () => {
      await i18n.changeLanguage('zh-CN');
      return {};
    },
  ],
  decorators: [
    Story => (
      <I18nextProvider i18n={i18n}>
        <Story />
      </I18nextProvider>
    ),
  ],
} satisfies Meta<typeof ContextDocumentImportStatus>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ready: Story = {
  args: { control: { state: { phase: 'preview', fileName: 'resume.docx' } } },
};

export const Parsing: Story = {
  args: {
    control: {
      ...actions,
      state: {
        phase: 'parsing',
        fileName: 'resume.pdf',
        completedPages: 2,
        totalPages: 5,
      },
    },
  },
};

export const NeedsConfiguration: Story = {
  args: {
    control: {
      ...actions,
      state: {
        phase: 'waiting_ocr',
        fileName: 'scan.pdf',
        pages: mixedPages,
      },
    },
  },
};

export const ConfirmPaidOcr: Story = {
  args: {
    control: {
      ...actions,
      state: {
        phase: 'waiting_ocr',
        fileName: 'scan.pdf',
        pages: mixedPages,
        ocrSource: 'byok',
        ocrProviderName: '阿里云',
        ocrModelName: 'qwen-vl-ocr',
      },
    },
  },
};

export const Partial: Story = {
  args: {
    control: {
      ...actions,
      state: {
        phase: 'partial',
        fileName: 'mixed.pdf',
        failedPages: [2],
        pages: [
          mixedPages[0],
          { pageNumber: 2, kind: 'scan', status: 'failed' },
          mixedPages[2],
        ],
        ocrSource: 'byok',
        ocrProviderName: '阿里云',
        ocrModelName: 'qwen-vl-ocr',
      },
    },
  },
};

/** 中文：面试上下文真实容器中的暂停恢复状态和扫描页进度。 */
export const OcrPaused: Story = {
  args: {
    control: {
      ...actions,
      onResumeImport: () => undefined,
      state: {
        phase: 'paused',
        pausedStage: 'ocr',
        fileName: 'mixed.pdf',
        completedPages: 3,
        totalPages: 4,
        pages: [
          mixedPages[0],
          { pageNumber: 2, kind: 'scan', status: 'complete' },
          { pageNumber: 3, kind: 'scan', status: 'pending' },
          { pageNumber: 4, kind: 'blank', status: 'skipped' },
        ],
        ocrSource: 'local',
        ocrProviderName: 'PP-OCR',
        ocrModelName: 'PP-OCRv6 Small',
      },
    },
  },
};

export const FailedEncoding: Story = {
  args: {
    control: {
      ...actions,
      state: {
        phase: 'failed',
        fileName: 'resume.txt',
        errorReason: 'document_encoding_required',
        encoding: 'utf-8',
      },
    },
  },
};

export const Cancelled: Story = {
  args: {
    control: {
      ...actions,
      state: { phase: 'cancelled', fileName: 'resume.pdf' },
    },
  },
};
