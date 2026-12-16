// 中文：共享文档状态控件通过文案夹具覆盖处理中、失败恢复与部分结果。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { DocumentImportStatus } from '../DocumentImportStatus';
import type { DocumentImportViewState } from '../documentImportTypes';
import { documentImportStoryText } from './documentImportStoryText';

const actions = {
  onCancelImport: () => undefined,
  onPauseImport: () => undefined,
  onResumeImport: () => undefined,
  onRemoveImport: () => undefined,
  onRetryImport: () => undefined,
  onAcceptPartial: () => undefined,
  onContinueOcr: () => undefined,
};
const meta = {
  title: 'Renderer/Shared/Documents/ImportStatus',
  component: DocumentImportStatus,
  args: { text: documentImportStoryText },
} satisfies Meta<typeof DocumentImportStatus>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Ready: Story = {
  args: {
    control: {
      state: {
        phase: 'preview',
        fileName: 'notes.pdf',
        completedPages: 5,
        totalPages: 5,
        canReRecognizePages: true,
      },
      onRequestOcrPages: () => undefined,
    },
  },
};
export const Parsing: Story = {
  args: {
    control: {
      ...actions,
      state: {
        phase: 'parsing',
        fileName: 'notes.pdf',
        completedPages: 2,
        totalPages: 5,
      },
    },
  },
};
export const Recognizing: Story = {
  args: {
    control: {
      ...actions,
      state: {
        phase: 'ocr',
        fileName: 'scanned-notes.pdf',
        completedPages: 3,
        totalPages: 8,
      },
    },
  },
};
export const PausingAfterPage: Story = {
  args: {
    control: {
      ...actions,
      state: {
        phase: 'ocr',
        fileName: 'scanned-notes.pdf',
        completedPages: 3,
        totalPages: 8,
        pauseRequested: true,
      },
    },
  },
};
export const PausedAndResumable: Story = {
  args: {
    control: {
      ...actions,
      state: {
        phase: 'paused',
        pausedStage: 'ocr',
        fileName: 'scanned-notes.pdf',
        completedPages: 3,
        totalPages: 8,
      },
    },
  },
};
export const Partial: Story = {
  args: {
    control: {
      ...actions,
      state: { phase: 'partial', fileName: 'notes.pdf', failedPages: [2, 4] },
    },
  },
};
export const Failed: Story = {
  args: {
    control: { ...actions, state: { phase: 'failed', fileName: 'notes.pdf' } },
  },
};

/** 中文：展示真实混合 PDF 页序及收费 OCR 的明确确认状态。 */
export const MixedPdfWaitingForOcr: Story = {
  args: {
    control: {
      ...actions,
      state: {
        phase: 'waiting_ocr',
        fileName: 'mixed-three-page.pdf',
        completedPages: 2,
        totalPages: 3,
        pages: [
          { pageNumber: 1, kind: 'text', status: 'complete' },
          { pageNumber: 2, kind: 'scan', status: 'pending' },
          { pageNumber: 3, kind: 'blank', status: 'skipped' },
        ],
        ocrSource: 'byok',
        ocrProviderName: 'Aliyun',
        ocrModelName: 'qwen-ocr',
      },
    },
  },
};

/** 中文：同一页同时含文字和图片时，需要确认整页发送。 */
export const SamePageMixedWaiting: Story = {
  args: {
    control: {
      ...actions,
      state: {
        phase: 'waiting_ocr',
        fileName: '图文资料.pdf',
        completedPages: 0,
        totalPages: 1,
        pages: [{ pageNumber: 1, kind: 'mixed', status: 'pending' }],
        ocrSource: 'byok',
        ocrProviderName: '阿里云',
        ocrModelName: 'ocr',
      },
    },
  },
};

/** 中文：识别完成后提醒检查混合页正文。 */
export const SamePageMixedReview: Story = {
  args: {
    control: {
      ...actions,
      state: {
        phase: 'preview',
        fileName: '图文资料.pdf',
        completedPages: 1,
        totalPages: 1,
        layoutWarningPages: [1],
        canReRecognizePages: true,
      },
      onRequestOcrPages: () => undefined,
    },
  },
};

/** 中文：多页混合内容默认显示页数，可展开查看具体页码。 */
export const LongMixedReview: Story = {
  args: {
    control: {
      ...actions,
      state: {
        phase: 'preview',
        fileName: '长文档.pdf',
        completedPages: 48,
        totalPages: 48,
        layoutWarningPages: [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23],
      },
    },
  },
};

/** 中文：混合页正在识别时显示当前页及本轮进度。 */
export const SamePageMixedRecognizing: Story = {
  args: {
    control: {
      ...actions,
      state: {
        phase: 'ocr',
        fileName: '图文资料.pdf',
        completedPages: 0,
        totalPages: 1,
        pages: [{ pageNumber: 1, kind: 'mixed', status: 'pending' }],
        ocrTargetPages: [1],
        ocrSource: 'local',
        ocrProviderName: 'PP-OCR',
        ocrModelName: 'Small',
      },
    },
  },
};

/** 中文：混合页识别失败后保留原文并提供重试及部分结果入口。 */
export const SamePageMixedFailed: Story = {
  args: {
    control: {
      ...actions,
      state: {
        phase: 'partial',
        fileName: '图文资料.pdf',
        completedPages: 0,
        totalPages: 1,
        pages: [{ pageNumber: 1, kind: 'mixed', status: 'failed' }],
        failedPages: [1],
        layoutWarningPages: [1],
        ocrSource: 'local',
        ocrProviderName: 'PP-OCR',
        ocrModelName: 'Small',
      },
    },
  },
};

const longPdfState: DocumentImportViewState = {
  phase: 'waiting_ocr',
  fileName: '面试知识资料-48页混合测试.pdf',
  totalPages: 48,
  completedPages: 32,
  pages: Array.from({ length: 48 }, (_, index) => {
    const position = (index % 12) + 1;
    return position === 12
      ? {
          pageNumber: index + 1,
          kind: 'blank' as const,
          status: 'skipped' as const,
        }
      : [4, 8, 9, 11].includes(position)
        ? {
            pageNumber: index + 1,
            kind: position === 9 ? ('mixed' as const) : ('scan' as const),
            status: 'pending' as const,
          }
        : {
            pageNumber: index + 1,
            kind: 'text' as const,
            status: 'complete' as const,
          };
  }),
  ocrSource: 'server',
  ocrProviderName: '阿里云',
  ocrModelName: 'qwen-ocr',
};

/** 中文：长文档同时覆盖文本、扫描和空白页，供多页布局和确认动作验收。 */
export const LongPdfWaitingForOcr: Story = {
  args: {
    control: {
      ...actions,
      state: longPdfState,
    },
  },
};

/** 中文：长文档 OCR 显示已完成扫描页的真实进度。 */
export const LongPdfRecognizing: Story = {
  args: {
    control: {
      ...actions,
      state: {
        ...longPdfState,
        phase: 'ocr',
        pages: (longPdfState.pages ?? []).map(page =>
          page.kind === 'scan' && page.pageNumber < 20
            ? { ...page, status: 'complete' as const }
            : page
        ),
      },
    },
  },
};

/** 中文：只重识别两页时，进度从本轮 0/2 开始。 */
export const LongPdfReRecognizing: Story = {
  args: {
    control: {
      ...actions,
      state: {
        ...longPdfState,
        phase: 'ocr',
        ocrTargetPages: [4, 8],
        pages: (longPdfState.pages ?? []).map(page =>
          page.kind === 'scan' && ![4, 8].includes(page.pageNumber)
            ? { ...page, status: 'complete' as const }
            : page
        ),
      },
    },
  },
};
