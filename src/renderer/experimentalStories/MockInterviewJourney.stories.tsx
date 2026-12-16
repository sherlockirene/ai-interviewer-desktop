// 全软件页面的模拟面试视觉实验，不连接真实麦克风或模型。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { MockInterviewJourney } from './MockInterviewJourney';

const meta = {
  title: 'Experimental/面试/模拟面试',
  component: MockInterviewJourney,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof MockInterviewJourney>;
export default meta;
type Story = StoryObj<typeof meta>;
export const FullJourney: Story = { name: '完整软件页面 · 模拟面试体验' };
