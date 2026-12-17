// 中文：由能力矩阵生成；修改矩阵后运行 pnpm storybook:acceptance:sync，禁止手写另一份清单。
import {
  acceptanceMeta,
  acceptanceStoryFactory,
} from './acceptanceStoryFactory';
const meta = {
  ...acceptanceMeta('acceptance-settings', '产品视觉验收/设置'),
  id: 'acceptance-settings',
  title: '产品视觉验收/设置',
};
export default meta;
export const Account = {
  ...acceptanceStoryFactory('account'),
  name: '账户与计费／未登录',
  play: acceptanceStoryFactory('account').play,
};
export const AccountTrial = {
  ...acceptanceStoryFactory('accountTrial'),
  name: '账户与计费／体验额度',
  play: acceptanceStoryFactory('accountTrial').play,
};
export const AccountTrialExpired = {
  ...acceptanceStoryFactory('accountTrialExpired'),
  name: '账户与计费／体验额度到期',
  play: acceptanceStoryFactory('accountTrialExpired').play,
};
export const SoftwareTrialExpired = {
  ...acceptanceStoryFactory('softwareTrialExpired'),
  name: '版本试用已到期',
  play: acceptanceStoryFactory('softwareTrialExpired').play,
};
export const AccountSubscription = {
  ...acceptanceStoryFactory('accountSubscription'),
  name: '账户与计费／订阅管理',
  tags: ['deferred-subscription-qualification'],
  parameters: {
    docs: {
      description: {
        story:
          '暂缓自动化视觉验收：支付宝订阅商户资质尚未取得；取得资质后恢复验收。',
      },
    },
  },
  play: acceptanceStoryFactory('accountSubscription').play,
};
export const AccountSubscriptionSandboxPending = {
  ...acceptanceStoryFactory('accountSubscriptionSandboxPending'),
  name: '账户与计费／沙箱待签约',
  tags: ['deferred-subscription-qualification'],
  parameters: {
    docs: {
      description: {
        story:
          '暂缓自动化视觉验收：支付宝订阅商户资质尚未取得；取得资质后恢复验收。',
      },
    },
  },
  play: acceptanceStoryFactory('accountSubscriptionSandboxPending').play,
};
export const General = {
  ...acceptanceStoryFactory('general'),
  name: '通用与外观',
  play: acceptanceStoryFactory('general').play,
};
export const Providers = {
  ...acceptanceStoryFactory('providers'),
  name: 'AI 服务',
  play: acceptanceStoryFactory('providers').play,
};
export const Tts = {
  ...acceptanceStoryFactory('ttsSettings'),
  name: '文本转语音',
  play: acceptanceStoryFactory('ttsSettings').play,
};
export const LocalModelsFirstRun = {
  ...acceptanceStoryFactory('localModelsFirstRun'),
  name: '首次提示（消息通知中心）',
  play: acceptanceStoryFactory('localModelsFirstRun').play,
};
export const LocalModelPicker = {
  ...acceptanceStoryFactory('localModelsPicker'),
  name: '选择本地能力与模型',
  play: acceptanceStoryFactory('localModelsPicker').play,
};
export const Ocr = {
  ...acceptanceStoryFactory('ocrSettings'),
  name: '本地文字识别',
  play: acceptanceStoryFactory('ocrSettings').play,
};
export const Speech = {
  ...acceptanceStoryFactory('speech'),
  name: '语音与采集',
  play: acceptanceStoryFactory('speech').play,
};
export const Memory = {
  ...acceptanceStoryFactory('memory'),
  name: '面试与记忆',
  play: acceptanceStoryFactory('memory').play,
};
export const KnowledgeImportAwaitingConfirmation = {
  ...acceptanceStoryFactory('knowledgeImportAwaitingConfirmation'),
  name: '知识导入待确认预览',
  play: acceptanceStoryFactory('knowledgeImportAwaitingConfirmation').play,
};
export const KnowledgeImportFailedPartial = {
  ...acceptanceStoryFactory('knowledgeImportFailedPartial'),
  name: '知识导入失败（部分确认）',
  play: acceptanceStoryFactory('knowledgeImportFailedPartial').play,
};
export const KnowledgeImportPaused = {
  ...acceptanceStoryFactory('knowledgeImportPaused'),
  name: '知识导入索引已暂停',
  play: acceptanceStoryFactory('knowledgeImportPaused').play,
};
export const KnowledgeSourceReady = {
  ...acceptanceStoryFactory('knowledgeSourceReady'),
  name: '知识资料入库完成',
  play: acceptanceStoryFactory('knowledgeSourceReady').play,
};
export const Shortcuts = {
  ...acceptanceStoryFactory('shortcuts'),
  name: '快捷键',
  play: acceptanceStoryFactory('shortcuts').play,
};
export const Diagnostics = {
  ...acceptanceStoryFactory('diagnostics'),
  name: '高级与诊断',
  play: acceptanceStoryFactory('diagnostics').play,
};
