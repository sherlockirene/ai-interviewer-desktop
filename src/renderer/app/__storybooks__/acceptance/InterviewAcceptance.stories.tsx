// 中文：由能力矩阵生成；修改矩阵后运行 pnpm storybook:acceptance:sync，禁止手写另一份清单。
import {
  acceptanceMeta,
  acceptanceStoryFactory,
} from './acceptanceStoryFactory';
const meta = {
  ...acceptanceMeta('acceptance-interview', '产品视觉验收/面试工作台'),
  id: 'acceptance-interview',
  title: '产品视觉验收/面试工作台',
};
export default meta;
export const Replay = {
  ...acceptanceStoryFactory('replay'),
  name: '会话与单题整轮复盘',
  play: acceptanceStoryFactory('replay').play,
};
export const MockInterview = {
  ...acceptanceStoryFactory('mockInterview'),
  name: '模拟面试完整流程',
  play: acceptanceStoryFactory('mockInterview').play,
};
export const ContextDocumentImport = {
  ...acceptanceStoryFactory('contextDocumentImport'),
  name: '简历与岗位文件导入',
  play: acceptanceStoryFactory('contextDocumentImport').play,
};
export const Empty = {
  ...acceptanceStoryFactory('empty'),
  name: '会话为空',
  play: acceptanceStoryFactory('empty').play,
};
export const ReadFailed = {
  ...acceptanceStoryFactory('readFailed'),
  name: '会话读取失败',
  play: acceptanceStoryFactory('readFailed').play,
};
export const AiUnavailable = {
  ...acceptanceStoryFactory('aiUnavailable'),
  name: 'AI 服务不可用',
  play: acceptanceStoryFactory('aiUnavailable').play,
};
export const MemorySearchDegraded = {
  ...acceptanceStoryFactory('memorySearchDegraded'),
  name: '长期记忆检索降级回答',
  play: acceptanceStoryFactory('memorySearchDegraded').play,
};
export const SttDenied = {
  ...acceptanceStoryFactory('sttDenied'),
  name: '语音权限被拒',
  play: acceptanceStoryFactory('sttDenied').play,
};
export const SttContinuous = {
  ...acceptanceStoryFactory('sttContinuous'),
  name: '持续识别进行中',
  play: acceptanceStoryFactory('sttContinuous').play,
};
export const SttSentenceCapture = {
  ...acceptanceStoryFactory('sttSentence'),
  name: '一句话识别与音频捕获',
  play: acceptanceStoryFactory('sttSentence').play,
};
export const OcrFailed = {
  ...acceptanceStoryFactory('ocrFailed'),
  name: 'OCR 识别失败',
  play: acceptanceStoryFactory('ocrFailed').play,
};
export const OcrEmpty = {
  ...acceptanceStoryFactory('ocrEmpty'),
  name: 'OCR 没有文字',
  play: acceptanceStoryFactory('ocrEmpty').play,
};
