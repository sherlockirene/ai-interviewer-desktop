// 中文：面试者单卡复盘视觉原型的 Storybook 验收入口。
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  type ReviewInsightPrototypeState,
  ReviewInsightVisualPrototype,
} from './ReviewInsightVisualPrototype';

/** 中文：单卡复盘原型的可控展示参数。 */
interface ReviewInsightStoryProps {
  /** 中文：切换生产组件状态，以及视觉原型专门设计的空态和错误态。 */
  state: ReviewInsightPrototypeState;
  /** 中文：切换高、中、低分结果，观察信息密度变化。 */
  scoreLevel: 'high' | 'medium' | 'low';
}

const meta = {
  argTypes: {
    scoreLevel: { control: 'select', options: ['high', 'medium', 'low'] },
    state: {
      control: 'select',
      options: ['ready', 'generating', 'partial', 'empty', 'error'],
    },
  },
  args: {
    scoreLevel: 'medium',
    state: 'ready' as ReviewInsightPrototypeState,
  },
  component: ReviewInsightVisualPrototype,
  decorators: [
    Story => (
      <div className="min-h-screen bg-zinc-950 p-5 text-zinc-100">
        <div className="mx-auto w-full max-w-[900px]">
          <Story />
        </div>
      </div>
    ),
  ],
  parameters: {
    backgrounds: { default: 'dark' },
    layout: 'fullscreen',
  },
  title: 'Renderer/Prototypes/Review/SingleCardVisualPrototype',
} satisfies Meta<ReviewInsightStoryProps>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 中文：单卡复盘完整结果。 */
export const Ready: Story = {};

/** 中文：正在生成，页面只保留一个明确的过程提示。 */
export const Generating: Story = { args: { state: 'generating' } };

/** 中文：部分结果可用时保留摘要、分数和维度分析。 */
export const PartialResult: Story = { args: { state: 'partial' } };

/** 中文：没有生成记录时提供明确的开始入口。 */
export const Empty: Story = { args: { state: 'empty' } };

/** 中文：没有可用正文时提供明确的错误和重试入口。 */
export const GenerationError: Story = { args: { state: 'error' } };

/** 中文：高分结果下的视觉密度。 */
export const HighScore: Story = { args: { scoreLevel: 'high' } };

/** 中文：低分结果下的视觉密度。 */
export const LowScore: Story = { args: { scoreLevel: 'low' } };
