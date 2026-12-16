import type { Meta, StoryObj } from '@storybook/react-vite';
import { KnowledgeSourcesPreview } from './KnowledgeSourcesPreview';

const meta = {
  title: 'Experimental/知识资料/文件表格与导入',
  component: KnowledgeSourcesPreview,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof KnowledgeSourcesPreview>;
export default meta;
type Story = StoryObj<typeof meta>;
/** 中文：资料表格、详情、待入库文件与批量确认。 */
export const 多文件管理: Story = {};
