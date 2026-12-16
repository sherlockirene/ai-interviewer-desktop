// 中文：正式单题复盘原布局的浅深主题表面对照。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ReviewPaletteSectionsPrototype } from './ReviewPaletteSectionsPrototype';
import {
  ScorePalettePrototype,
  type ScorePalettePrototypeProps,
} from './ScorePalettePrototype';

const meta = {
  args: { mode: 'light', palette: 'coolMist', missingDimension: false },
  component: ScorePalettePrototype,
  parameters: { layout: 'fullscreen' },
  title: 'Components/Theme/ScorePalettePrototype',
} satisfies Meta<ScorePalettePrototypeProps>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 中文：浅色背景只改变画布/模块表面，完整保留正式图表及彩色图例。 */
export const Light: Story = {
  args: { mode: 'light', palette: 'coolMist' },
  name: '冷雾蓝 · 浅色',
};

/** 中文：深色背景只改变画布/模块表面，完整保留正式图表及彩色图例。 */
export const Dark: Story = {
  args: { mode: 'dark', palette: 'coolMist' },
  name: '冷雾蓝 · 深色',
};

/** 中文：温润的米白与暖石墨配色，保留原组件布局和业务评分色。 */
export const WarmPorcelainLight: Story = {
  args: { mode: 'light', palette: 'warmPorcelain' },
  name: '暖瓷 · 浅色',
};

/** 中文：暖石墨深色表面，保留原组件布局和业务评分色。 */
export const WarmPorcelainDark: Story = {
  args: { mode: 'dark', palette: 'warmPorcelain' },
  name: '暖瓷 · 深色',
};

/** 中文：更清晰的蓝灰层次，保留原组件布局和业务评分色。 */
export const BlueSlateLight: Story = {
  args: { mode: 'light', palette: 'blueSlate' },
  name: '蓝灰 · 浅色',
};

/** 中文：更深的蓝灰表面，保留原组件布局和业务评分色。 */
export const BlueSlateDark: Story = {
  args: { mode: 'dark', palette: 'blueSlate' },
  name: '蓝灰 · 深色',
};

/** 中文：复用应用中性表面角色的珍珠灰与石墨色，不使用纯白纯黑。 */
export const PearlGraphiteLight: Story = {
  args: { mode: 'light', palette: 'pearlGraphite' },
  name: '珍珠石墨 · 浅色',
};

/** 中文：柔和石墨深色背景，保留原组件布局和评分语义色。 */
export const PearlGraphiteDark: Story = {
  args: { mode: 'dark', palette: 'pearlGraphite' },
  name: '珍珠石墨 · 深色',
};

/** 中文：低饱和鼠尾草灰绿背景，评分图例色和业务语义保持不变。 */
export const SageLight: Story = {
  args: { mode: 'light', palette: 'sage' },
  name: '鼠尾草 · 浅色',
};

/** 中文：深森林石墨背景，避免高饱和绿与原评分图例冲突。 */
export const SageDark: Story = {
  args: { mode: 'dark', palette: 'sage' },
  name: '鼠尾草 · 深色',
};

/** 中文：轻微紫灰倾向的浅色表面，避免紫色变成大面积强调色。 */
export const LavenderSlateLight: Story = {
  args: { mode: 'light', palette: 'lavenderSlate' },
  name: '雾紫石板 · 浅色',
};

/** 中文：低饱和夜紫石板表面，保留原有彩色数据系列。 */
export const LavenderSlateDark: Story = {
  args: { mode: 'dark', palette: 'lavenderSlate' },
  name: '雾紫石板 · 深色',
};

/** 中文：浅色双分区使用中性表面层级，保持彩色数据图例。 */
export const LightReviewAreas: Story = {
  args: { mode: 'light', palette: 'coolMist' },
  name: '单卡 + 整轮 · 浅色',
  render: () => <ReviewPaletteSectionsPrototype mode="light" />,
};

/** 中文：深色双分区使用石墨表面层级，保持彩色数据图例。 */
export const DarkReviewAreas: Story = {
  args: { mode: 'dark', palette: 'blueSlate' },
  name: '单卡 + 整轮 · 深色',
  render: () => <ReviewPaletteSectionsPrototype mode="dark" />,
};

/** 中文：分值缺失仍保留原有状态提示，不把缺失误画成低分。 */
export const MissingDimension: Story = {
  args: { mode: 'light', palette: 'coolMist', missingDimension: true },
};
