// 中文：待处理提问区的独立视觉实验，使用真实主页面组件。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ProductStageApplication } from './productStage/ProductStageApplication';
import './pendingComposerPreview.css';

function PendingComposerPreview() {
  return (
    <div className="pending-composer-preview">
      <ProductStageApplication />
    </div>
  );
}

const meta = {
  title: 'Experimental/面试/待处理输入区',
  component: PendingComposerPreview,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof PendingComposerPreview>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Main: Story = { name: '完整主页面 · 输入区' };
