// 中文：由能力矩阵生成；修改矩阵后运行 pnpm storybook:acceptance:sync，禁止手写另一份清单。
import {
  acceptanceMeta,
  acceptanceStoryFactory,
} from './acceptanceStoryFactory';
const meta = {
  ...acceptanceMeta('acceptance-about', '产品视觉验收/关于'),
  id: 'acceptance-about',
  title: '产品视觉验收/关于',
};
export default meta;
export const Page = {
  ...acceptanceStoryFactory('about'),
  name: '关于程序',
  play: acceptanceStoryFactory('about').play,
};
