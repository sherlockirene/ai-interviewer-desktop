import {
  DEEPSEEK_FLASH_MODEL,
  DEEPSEEK_V4_PRO_MODEL,
} from 'shared/ai/modelDisplayNames';

/** E06 自己的叙事阶段，不复用其它集的阶段枚举。 */
export const BYOK_DEEPSEEK_FLASH = {
  apiId: DEEPSEEK_FLASH_MODEL.apiId,
  officialName: DEEPSEEK_FLASH_MODEL.displayName,
  revision: DEEPSEEK_FLASH_MODEL.revision,
} as const;
export const BYOK_DEEPSEEK_API_MODEL_IDS = [
  BYOK_DEEPSEEK_FLASH.apiId,
  DEEPSEEK_V4_PRO_MODEL.apiId,
] as const;

export const BYOK_STORY_STAGES = [
  'byok-hook',
  'byok-definition',
  'home',
  'account-menu-open',
  'settings-home',
  'ai-services',
  'credential-form',
  'credential-provider-menu',
  'credential-provider-selected',
  'credential-key-entered',
  'credential-validating',
  'credential-saved',
  'credential-closed',
  'model-picker-open',
  'model-selected',
  'interview-ready',
  'transcribing',
  'pending',
  'answer-streaming',
  'answer-complete',
  'usage-proof',
] as const;

export type ByokStoryStage = (typeof BYOK_STORY_STAGES)[number];

export const BYOK_STORY_STAGE_LABELS: Record<ByokStoryStage, string> = {
  'byok-hook': '黑幕问题钩子',
  'byok-definition': '黑幕解释 BYOK',
  home: '主页',
  'account-menu-open': '打开账户菜单',
  'settings-home': '打开设置',
  'ai-services': '进入 AI 服务',
  'credential-form': '添加凭据',
  'credential-provider-menu': '选择服务商',
  'credential-provider-selected': '选择 DeepSeek',
  'credential-key-entered': '填入您自己的 API Key',
  'credential-validating': '验证并保存',
  'credential-saved': '凭据已保存',
  'credential-closed': '返回能力卡片',
  'model-picker-open': '打开模型列表',
  'model-selected': `已选择 ${BYOK_DEEPSEEK_FLASH.officialName}`,
  'interview-ready': '回到面试主页',
  transcribing: '面试官提问 · 实时转写',
  pending: '转写完成 · 等待发送',
  'answer-streaming': '发送 · 回答开始生成',
  'answer-complete': '参考回答生成完成',
  'usage-proof': 'Token 用量证明',
};
