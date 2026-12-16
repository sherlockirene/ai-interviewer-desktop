// 中文：并排可切换地审阅 PDF 文本提取、OCR 同意与本地自动识别流程。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import './documentImportOcrFlowPreview.css';
import {
  DocumentImportOcrFlowPreview,
  type DocumentImportOcrFlowPreviewProps,
} from './DocumentImportOcrFlowPreview';

const meta = {
  title: 'Experimental/Documents/PDF OCR Flow',
  component: DocumentImportOcrFlowPreview,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          '视觉探索：按 mixed-three-page.pdf 夹具真实结构演示逐页结果（第 1 页有文字、第 2 页是扫描图像、第 3 页为空白）。正式 OCR 目前只注册 Tesseract 与 PP-OCR 本地模型；云端服务、模型与付费确认仅作交互示意，不代表已有云端 OCR Provider。',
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
        className="min-h-screen w-full"
      >
        <Story />
      </ThemeScope>
    ),
  ],
} satisfies Meta<typeof DocumentImportOcrFlowPreview>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 中文：已选本地 PP-OCR 时自动开始剩余扫描页识别，无额外确认按钮。 */
export const LocalOcrAutomatic: Story = {
  args: { scenario: 'local-auto' } satisfies DocumentImportOcrFlowPreviewProps,
};

/** 中文：云端示意路由在请求前显示服务/模型及发送和费用说明。 */
export const PaidOcrConfirmation: Story = {
  args: { scenario: 'paid-confirmation' },
};

/** 中文：没有就绪能力时说明页面类型与所需能力，并提供设置入口。 */
export const OcrUnavailable: Story = {
  args: { scenario: 'unavailable' },
};
