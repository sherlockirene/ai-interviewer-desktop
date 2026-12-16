// 中文：共享文件选择控件由业务注入文字，不读取或解析文件。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { DocumentFileInput } from '../DocumentFileInput';

const meta = {
  title: 'Renderer/Shared/Documents/FileInput',
  component: DocumentFileInput,
  args: {
    text: {
      dropzone: 'Drag file here, or ',
      clickUpload: 'click to upload',
      replaceFile: 'choose another file',
      supportedFormats: 'PDF, DOCX, TXT, Markdown, PNG, JPEG',
    },
  },
} satisfies Meta<typeof DocumentFileInput>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Ready: Story = {};
export const Disabled: Story = { args: { disabled: true } };
export const CompactReplacement: Story = { args: { compact: true } };
