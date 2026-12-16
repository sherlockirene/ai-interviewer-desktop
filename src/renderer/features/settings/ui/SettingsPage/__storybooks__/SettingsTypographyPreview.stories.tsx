// 中文：字体选择嵌入通用外观设置页的主题与状态预览。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { SettingsTypographyPreview } from './SettingsTypographyPreview';

const meta = {
  title: 'Components/SettingsPage/General Appearance Typography',
  component: SettingsTypographyPreview,
  parameters: { layout: 'fullscreen' },
  args: { mode: 'dark', accent: 'mint' },
  argTypes: {
    mode: { control: 'select', options: ['light', 'dark', 'system'] },
    accent: { control: 'select', options: ['mint', 'blue', 'violet'] },
  },
} satisfies Meta<typeof SettingsTypographyPreview>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 中文：默认收起态，展示字体设置在外观卡片中的紧凑位置。 */
export const GeneralAppearance: Story = {};

/** 中文：直接拖动分类栏右侧分隔条，观察导航和内容区的比例变化。 */
export const ResizableSidebar: Story = {
  parameters: {
    docs: {
      description: {
        story:
          '拖动左侧分类栏右缘调整宽度；也可聚焦分隔条后使用方向键、Home 和 End。',
      },
    },
  },
};

/** 中文：浅色外观下的完整设置页呈现。 */
export const LightAppearance: Story = { args: { mode: 'light' } };

/** 中文：最大字号检查态，便于直接观察 130% 下的布局换行与密度。 */
export const MaximumTypographyScale: Story = {
  args: { initialFontScale: 130 },
};

/** 中文：浅色外观下的最大字号检查态。 */
export const MaximumTypographyScaleLight: Story = {
  args: { initialFontScale: 130, mode: 'light' },
};
