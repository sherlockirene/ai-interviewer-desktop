// 中文：直接预览正式共享导入卡片在混合 PDF 付费确认时的实际呈现。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { DocumentImportStatus } from 'renderer/shared/ui/documents/DocumentImportStatus';
import { documentImportStoryText } from 'renderer/shared/ui/documents/__storybooks__/documentImportStoryText';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';

const pages = [
  { pageNumber: 1, kind: 'text' as const, status: 'complete' as const },
  { pageNumber: 2, kind: 'scan' as const, status: 'pending' as const },
  { pageNumber: 3, kind: 'blank' as const, status: 'skipped' as const },
];
const fourPageOcrProgress = [
  pages[0],
  { pageNumber: 2, kind: 'scan' as const, status: 'complete' as const },
  { pageNumber: 3, kind: 'scan' as const, status: 'pending' as const },
  { pageNumber: 4, kind: 'blank' as const, status: 'skipped' as const },
];

const meta = {
  title: 'Experimental/Documents/PDF OCR Production Card',
  component: DocumentImportStatus,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          '使用正式共享 DocumentImportStatus；三页 PDF 显示第 1 页文字已提取、第 2 页需要 OCR、第 3 页为空白跳过。',
      },
    },
  },
  decorators: [
    (Story, context) => (
      <ThemeScope
        preferences={{
          mode: context.globals.darkMode === 'light' ? 'light' : 'dark',
          accent: 'mint',
        }}
        className="min-h-screen w-full p-6"
      >
        <main className="mx-auto w-full max-w-5xl">
          <Story />
        </main>
      </ThemeScope>
    ),
  ],
} satisfies Meta<typeof DocumentImportStatus>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 中文：云端 BYOK 在发送扫描页前展示目标页、模型和费用确认。 */
export const PaidConfirmation: Story = {
  args: {
    text: documentImportStoryText,
    control: {
      state: {
        phase: 'waiting_ocr',
        fileName: 'mixed-three-page.pdf',
        completedPages: 2,
        totalPages: 3,
        pages,
        ocrSource: 'byok',
        ocrProviderName: 'Aliyun',
        ocrModelName: 'qwen-ocr',
      },
      onContinueOcr: () => undefined,
      onRemoveImport: () => undefined,
    },
  },
};

/** 中文：本地 OCR 展示同一页摘要和免费的离线执行方式。 */
export const LocalReady: Story = {
  args: {
    text: documentImportStoryText,
    control: {
      state: {
        phase: 'ocr',
        fileName: 'mixed-three-page.pdf',
        completedPages: 2,
        totalPages: 3,
        pages,
        ocrSource: 'local',
        ocrProviderName: 'PP-OCR',
        ocrModelName: 'PP-OCRv6 Small',
      },
      onPauseImport: () => undefined,
      onRemoveImport: () => undefined,
    },
  },
};

/** 中文：处理中状态将进度限制为扫描页，并标记当前识别页。 */
export const Recognizing: Story = {
  args: {
    text: documentImportStoryText,
    control: {
      state: {
        phase: 'ocr',
        fileName: 'mixed-three-page.pdf',
        completedPages: 2,
        totalPages: 3,
        pages: [
          pages[0],
          { pageNumber: 2, kind: 'scan', status: 'pending' },
          pages[2],
        ],
        ocrSource: 'local',
        ocrProviderName: 'PP-OCR',
        ocrModelName: 'PP-OCRv6 Small',
      },
      onPauseImport: () => undefined,
      onRemoveImport: () => undefined,
    },
  },
};

/** 中文：确认后由平台账户扣费，检查服务端提示和同一确认布局。 */
export const ServerConfirmation: Story = {
  args: {
    text: documentImportStoryText,
    control: {
      state: {
        phase: 'waiting_ocr',
        fileName: 'mixed-three-page.pdf',
        pages,
        ocrSource: 'server',
        ocrProviderName: 'Platform OCR',
        ocrModelName: 'vision-ocr-v1',
      },
      onContinueOcr: () => undefined,
      onRemoveImport: () => undefined,
    },
  },
};

/** 中文：设置中没有可用 OCR 时展示原因，保持无确认按钮的空状态。 */
export const OcrUnavailable: Story = {
  args: {
    text: documentImportStoryText,
    control: {
      state: {
        phase: 'waiting_ocr',
        fileName: 'mixed-three-page.pdf',
        pages,
      },
      onRemoveImport: () => undefined,
    },
  },
};

/** 中文：部分识别失败时标出问题页，并展示重试和接受部分结果操作。 */
export const PartialFailure: Story = {
  args: {
    text: documentImportStoryText,
    control: {
      state: {
        phase: 'partial',
        fileName: 'mixed-three-page.pdf',
        completedPages: 2,
        totalPages: 3,
        failedPages: [2],
        pages: [
          pages[0],
          { pageNumber: 2, kind: 'scan', status: 'failed' },
          pages[2],
        ],
        ocrSource: 'byok',
        ocrProviderName: 'Aliyun',
        ocrModelName: 'qwen-ocr',
      },
      onRetryImport: () => undefined,
      onAcceptPartial: () => undefined,
      onRemoveImport: () => undefined,
    },
  },
};

/** 中文：多扫描页任务暂停后显示准确的扫描页进度和恢复按钮。 */
export const PausedAndResumable: Story = {
  args: {
    text: documentImportStoryText,
    control: {
      state: {
        phase: 'paused',
        pausedStage: 'ocr',
        fileName: 'mixed-four-page.pdf',
        completedPages: 3,
        totalPages: 4,
        pages: fourPageOcrProgress,
        ocrSource: 'local',
        ocrProviderName: 'PP-OCR',
        ocrModelName: 'PP-OCRv6 Small',
      },
      onResumeImport: () => undefined,
      onRemoveImport: () => undefined,
    },
  },
};

/** 中文：仅解析尚未进入 OCR 时显示不定进度与可暂停动作。 */
export const Parsing: Story = {
  args: {
    text: documentImportStoryText,
    control: {
      state: {
        phase: 'parsing',
        fileName: 'mixed-three-page.pdf',
      },
      onPauseImport: () => undefined,
      onRemoveImport: () => undefined,
    },
  },
};
