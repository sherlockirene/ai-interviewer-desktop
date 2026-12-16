/** 中文：完整应用验收工具栏唯一允许选择的运行态；不改变正式产品配置。 */
export const FULL_APPLICATION_ACCEPTANCE_SCENARIOS = {
  normal: { label: '正常态' },
  /** 中文：含已准备资料和确定性出题的模拟面试验收场景。 */
  'mock-interview': { label: '模拟面试完整流程' },
  'account-trial': { label: '体验账号额度' },
  'account-trial-expired': { label: '体验账号额度已到期' },
  'software-trial-expired': { label: '软件版本试用已到期' },
  /** 中文：认证账户、当前 Pro 周期及续费管理的内存验收场景。 */
  'account-subscription': { label: '账户与计费／订阅管理' },
  /** 中文：等待沙箱签约确认，使用工作台导入入口且不访问真实支付宝。 */
  'account-subscription-sandbox-pending': { label: '账户与计费／沙箱待签约' },
  'local-models-first-run': { label: '本地模型首次启动' },
  'tts-review': { label: '复习卡片自动朗读' },
  'tts-exam': { label: '模拟考试题目朗读' },
  'replay-empty': { label: '会话为空' },
  /** 中文：首次读取失败，供验收真实错误态与正式重试恢复路径。 */
  'replay-load-failed': { label: '会话读取失败（可重试）' },
  'ai-unavailable': { label: 'AI 服务不可用' },
  'stt-permission-denied': { label: 'STT 权限被拒' },
  'stt-long-running': { label: '持续识别进行中' },
  'stt-sentence-capture': { label: '一句话识别与音频捕获' },
  'ocr-failure': { label: 'OCR 识别失败' },
  'ocr-empty-result': { label: 'OCR 无识别文字' },
  'knowledge-import-awaiting-confirmation': { label: '知识导入待确认预览' },
  'knowledge-import-failed-partial': { label: '知识导入失败（部分确认）' },
  'knowledge-import-paused': { label: '知识导入索引已暂停' },
  'knowledge-source-ready': { label: '知识资料入库完成' },
  'context-document-import': { label: '简历与岗位文件导入' },
  /** 中文：长期检索失败时保留回答并在对应卡片轻量提示。 */
  'memory-search-degraded': { label: '长期记忆检索降级回答' },
} as const;

/** 中文：完整应用验收场景的稳定 ID，由隔离运行时和 Play 验收共同消费。 */
export type FullApplicationAcceptanceScenario =
  keyof typeof FULL_APPLICATION_ACCEPTANCE_SCENARIOS;

/** 中文：把 Storybook 外部全局值收窄为受支持场景，避免未知值污染正常态。 */
export const resolveFullApplicationAcceptanceScenario = (
  /** 中文：Storybook globals 提供的未校验场景值。 */
  value: unknown
): FullApplicationAcceptanceScenario =>
  typeof value === 'string' &&
  Object.prototype.hasOwnProperty.call(
    FULL_APPLICATION_ACCEPTANCE_SCENARIOS,
    value
  )
    ? (value as FullApplicationAcceptanceScenario)
    : 'normal';

/** 中文：供完整应用验收工具栏显示的有限场景选项。 */
export const FULL_APPLICATION_ACCEPTANCE_SCENARIO_OPTIONS = Object.entries(
  FULL_APPLICATION_ACCEPTANCE_SCENARIOS
).map(([value, scenario]) => ({ value, title: scenario.label }));
