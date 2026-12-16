// 中文：复用文件选择器只展示和分发文件事件，不调用解析服务。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ContextDocumentFileInput } from '../ContextDocumentFileInput';

const meta = {
  title: 'Renderer/Components/InterviewContext/DocumentFileInput',
  component: ContextDocumentFileInput,
  tags: ['autodocs'],
  args: {
    dropzoneText: 'Drag file here, or ',
    clickUploadText: 'click to upload',
  },
} satisfies Meta<typeof ContextDocumentFileInput>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ready: Story = {};
export const Disabled: Story = { args: { disabled: true } };
