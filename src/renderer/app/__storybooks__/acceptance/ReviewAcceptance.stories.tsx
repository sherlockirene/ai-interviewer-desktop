// 中文：由能力矩阵生成；修改矩阵后运行 pnpm storybook:acceptance:sync，禁止手写另一份清单。
import {
  acceptanceMeta,
  acceptanceStoryFactory,
} from './acceptanceStoryFactory';
const meta = {
  ...acceptanceMeta('acceptance-review', '产品视觉验收/复习与练习'),
  id: 'acceptance-review',
  title: '产品视觉验收/复习与练习',
};
export default meta;
export const ReviewTts = {
  ...acceptanceStoryFactory('reviewTts'),
  name: '复习题干自动朗读',
  play: acceptanceStoryFactory('reviewTts').play,
};
export const ExamTts = {
  ...acceptanceStoryFactory('examTts'),
  name: '考试题干朗读',
  play: acceptanceStoryFactory('examTts').play,
};
export const Overview = {
  ...acceptanceStoryFactory('review'),
  name: '计划总览',
  play: acceptanceStoryFactory('review').play,
};
export const Empty = {
  ...acceptanceStoryFactory('reviewEmpty'),
  name: '没有复习计划',
  play: acceptanceStoryFactory('reviewEmpty').play,
};
export const ReadFailed = {
  ...acceptanceStoryFactory('reviewFailed'),
  name: '计划读取失败',
  play: acceptanceStoryFactory('reviewFailed').play,
};
export const PracticeMissing = {
  ...acceptanceStoryFactory('practiceMissing'),
  name: '练习会话不可恢复',
  play: acceptanceStoryFactory('practiceMissing').play,
};
