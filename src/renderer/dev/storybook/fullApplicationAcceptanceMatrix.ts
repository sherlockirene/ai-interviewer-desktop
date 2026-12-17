import type { AcceptanceCoverageGap } from './acceptanceEntryTypes';
import type { AcceptancePreparation } from './acceptancePreparation';
// 中文：生产视觉验收唯一能力登记源；Story、Docs 和覆盖测试共同读取。
import type { FullApplicationAcceptanceScenario } from './fullApplicationAcceptanceScenarios';

/** 中文：有限的正式准备操作，不承载自制 UI 或绕过业务的展示状态。 */
export interface AcceptanceScene {
  /** 中文：产品能力分类。 */
  capability: string;
  /** 中文：左侧可阅读的场景名称。 */
  label: string;
  /** 中文：固定 Storybook 链接身份。 */
  storyId: string;
  /** 中文：正式路由入口。 */
  route: string;
  /** 中文：外部接口的确定性运行态。 */
  scenario: FullApplicationAcceptanceScenario;
  /** 中文：场景准备声明，不以场景身份扩展共享组件分支。 */
  preparation: AcceptancePreparation;
  /** 中文：复习计划外部读取结果。 */
  reviewPlanState?: 'normal' | 'empty' | 'load-failed';
  /** 中文：目视验收要点，不等价于已经人工确认。 */
  checkpoint: string;
  /** 中文：自动化验收暂缓原因；场景仍保留在导航与覆盖矩阵中。 */
  testSkipReason?: string;
}

/** 中文：仅对商户资质未取得的订阅视觉场景启用明确的测试跳过标记。 */
export const DEFERRED_SUBSCRIPTION_TEST_TAG =
  'deferred-subscription-qualification';

/** 中文：能力矩阵中的稳定场景登记；主题组合不重复创建条目。 */
export const ACCEPTANCE_SCENES = {
  reviewTts: {
    capability: '题目朗读',
    label: '复习题干自动朗读',
    storyId: 'acceptance-review--review-tts',
    route: '/review/practice/acceptance-tts-review',
    scenario: 'tts-review',
    preparation: { kind: 'question-speech', context: 'review' },
    checkpoint:
      '复习当前卡片答案揭晓前自动朗读；可关闭自动朗读、停止及重播；题目资产持久复用',
  },
  examTts: {
    capability: '题目朗读',
    label: '考试题干朗读',
    storyId: 'acceptance-review--exam-tts',
    route: '/review/practice/acceptance-tts-exam',
    scenario: 'tts-exam',
    preparation: { kind: 'question-speech', context: 'exam' },
    checkpoint: '恢复冻结考试队列，隐藏答案时朗读题干；停止后仍停留当前题',
  },
  replay: {
    capability: '面试工作台',
    label: '会话与单题整轮复盘',
    storyId: 'acceptance-interview--replay',
    route: '/',
    scenario: 'normal',
    preparation: { kind: 'interview' },
    checkpoint: '会话选中、单题图表、整轮报告及吸顶标题',
  },
  mockInterview: {
    capability: '模拟面试',
    label: '模拟面试完整流程',
    storyId: 'acceptance-interview--mock-interview',
    route: '/',
    scenario: 'mock-interview',
    preparation: { kind: 'interview' },
    checkpoint: '已提取简历岗位，开始模拟并连续提交回答，生成不同题目',
  },
  contextDocumentImport: {
    capability: '面试上下文',
    label: '简历与岗位文件导入',
    storyId: 'acceptance-interview--context-document-import',
    route: '/',
    scenario: 'context-document-import',
    preparation: { kind: 'interview' },
    checkpoint:
      '通过正式简历和岗位文件入口导入图片，由就绪的 Local OCR 自动识别并进入资料已导入状态',
  },
  empty: {
    capability: '面试工作台',
    label: '会话为空',
    storyId: 'acceptance-interview--empty',
    route: '/',
    scenario: 'replay-empty',
    preparation: { kind: 'interview' },
    checkpoint: '空列表及正式新建引导，不能显示读取错误',
  },
  readFailed: {
    capability: '面试工作台',
    label: '会话读取失败',
    storyId: 'acceptance-interview--read-failed',
    route: '/',
    scenario: 'replay-load-failed',
    preparation: { kind: 'interview' },
    checkpoint: '错误说明、重试按钮及重试后恢复列表',
  },
  aiUnavailable: {
    capability: '面试工作台',
    label: 'AI 服务不可用',
    storyId: 'acceptance-interview--ai-unavailable',
    route: '/',
    scenario: 'ai-unavailable',
    preparation: { kind: 'interview' },
    checkpoint: '正式发送失败反馈及消息历史',
  },
  memorySearchDegraded: {
    capability: '面试工作台',
    label: '长期记忆检索降级回答',
    storyId: 'acceptance-interview--memory-search-degraded',
    route: '/',
    scenario: 'memory-search-degraded',
    preparation: { kind: 'interview' },
    checkpoint:
      '对应答案 Token Usage 尾部提示未使用长期记忆；答案保留，页面无通知弹层',
  },
  sttDenied: {
    capability: '面试工作台',
    label: '语音权限被拒',
    storyId: 'acceptance-interview--stt-denied',
    route: '/',
    scenario: 'stt-permission-denied',
    preparation: { kind: 'interview' },
    checkpoint: '权限状态、恢复入口与启动失败反馈',
  },
  sttContinuous: {
    capability: '实时语音转写',
    label: '持续识别进行中',
    storyId: 'acceptance-interview--stt-continuous',
    route: '/',
    scenario: 'stt-long-running',
    preparation: { kind: 'interview' },
    checkpoint: '长时监听状态、实时文字增量与音频电平',
  },
  sttSentence: {
    capability: '实时语音转写',
    label: '一句话识别与音频捕获',
    storyId: 'acceptance-interview--stt-sentence-capture',
    route: '/',
    scenario: 'stt-sentence-capture',
    preparation: { kind: 'interview' },
    checkpoint: '句子已采纳、转写浮层收起、音频捕获仍在进行',
  },
  ocrFailed: {
    capability: '面试工作台',
    label: 'OCR 识别失败',
    storyId: 'acceptance-interview--ocr-failed',
    route: '/',
    scenario: 'ocr-failure',
    preparation: { kind: 'interview' },
    checkpoint: '识别失败后输入区保留及正式错误反馈',
  },
  ocrEmpty: {
    capability: '面试工作台',
    label: 'OCR 没有文字',
    storyId: 'acceptance-interview--ocr-empty',
    route: '/',
    scenario: 'ocr-empty-result',
    preparation: { kind: 'interview' },
    checkpoint: '无文字反馈与识别失败区分',
  },
  account: {
    capability: '设置',
    label: '账户与计费／未登录',
    storyId: 'acceptance-settings--account',
    route: '/settings',
    scenario: 'normal',
    preparation: { kind: 'settings', section: 'account' },
    checkpoint: '正式登录表单、账户状态与安全边距',
  },
  accountTrial: {
    capability: '设置',
    label: '账户与计费／体验额度',
    storyId: 'acceptance-settings--account-trial',
    route: '/settings',
    scenario: 'account-trial',
    preparation: { kind: 'settings', section: 'account' },
    checkpoint: '正式账户页面显示体验额度、到期时间与总余额',
  },
  accountTrialExpired: {
    capability: '设置',
    label: '账户与计费／体验额度到期',
    storyId: 'acceptance-settings--account-trial-expired',
    route: '/settings',
    scenario: 'account-trial-expired',
    preparation: { kind: 'settings', section: 'account' },
    checkpoint: '正式账户页面区分到期体验额度与保留的引导奖励',
  },
  softwareTrialExpired: {
    capability: '软件试用',
    label: '版本试用已到期',
    storyId: 'acceptance-settings--software-trial-expired',
    route: '/',
    scenario: 'software-trial-expired',
    preparation: {
      kind: 'ready',
      target: {
        kind: 'selector',
        selector: '[data-testid="software-trial-expired"]',
      },
    },
    checkpoint: '明确展示当前版本试用到期、保留本机数据并提供账户恢复入口',
  },
  accountSubscription: {
    capability: '设置',
    label: '账户与计费／订阅管理',
    storyId: 'acceptance-settings--account-subscription',
    route: '/settings',
    scenario: 'account-subscription',
    preparation: {
      kind: 'settings',
      section: 'account',
      ready: {
        kind: 'selector',
        selector: '[data-testid="account-subscription-section"]',
      },
    },
    checkpoint:
      '保留正式账户余额和状态；展示三档订阅、当前 Pro 周期；管理续费后内联显示详情，取消需二次确认；所有操作仅使用内存桥',
    testSkipReason:
      '暂缓自动化视觉验收：支付宝订阅商户资质尚未取得；取得资质后恢复验收。',
  },
  accountSubscriptionSandboxPending: {
    capability: '设置',
    label: '账户与计费／沙箱待签约',
    storyId: 'acceptance-settings--account-subscription-sandbox-pending',
    route: '/settings',
    scenario: 'account-subscription-sandbox-pending',
    preparation: {
      kind: 'settings',
      section: 'account',
      ready: {
        kind: 'selector',
        selector: '[data-testid="account-subscription-section"]',
      },
    },
    checkpoint:
      '正式账户页显示待签约状态、工作台导入与打开入口；全部使用内存桥，不连接支付宝',
    testSkipReason:
      '暂缓自动化视觉验收：支付宝订阅商户资质尚未取得；取得资质后恢复验收。',
  },
  general: {
    capability: '设置',
    label: '通用与外观',
    storyId: 'acceptance-settings--general',
    route: '/settings',
    scenario: 'normal',
    preparation: { kind: 'settings', section: 'general' },
    checkpoint: '主题、字体、字号、分类栏拖动与控件焦点',
  },
  providers: {
    capability: '设置',
    label: 'AI 服务',
    storyId: 'acceptance-settings--providers',
    route: '/settings',
    scenario: 'normal',
    preparation: { kind: 'settings', section: 'provider' },
    checkpoint: '能力导航、服务卡片、模型及凭据操作',
  },
  ttsSettings: {
    capability: '设置',
    label: '文本转语音',
    storyId: 'acceptance-settings--tts',
    route: '/settings',
    scenario: 'normal',
    preparation: {
      kind: 'settings',
      section: 'provider',
      domain: 'tts',
      ready: {
        kind: 'selector',
        selector:
          '#settings-service-panel-tts:has([data-tts-provider-id="aliyun"][tabindex="0"]):has([data-tts-provider-id="local-kokoro"][tabindex="0"])',
      },
    },
    checkpoint: 'TTS 模型/音色、复用凭据与本地资源就绪；不执行真实合成或计费',
  },
  localModelsFirstRun: {
    capability: '本地模型引导',
    label: '首次提示（消息通知中心）',
    storyId: 'acceptance-settings--local-models-first-run',
    route: '/',
    scenario: 'local-models-first-run',
    preparation: { kind: 'local-model-notice' },
    checkpoint: '主界面保持可见；首次本地模型提示只出现在现有消息通知中心',
  },
  localModelsPicker: {
    capability: '本地模型引导',
    label: '选择本地能力与模型',
    storyId: 'acceptance-settings--local-model-picker',
    route: '/',
    scenario: 'local-models-first-run',
    preparation: { kind: 'local-model-picker' },
    checkpoint:
      '通过消息通知中心打开正式选择器；OCR 下拉框默认 PP-OCR 且可切换 Tesseract',
  },
  ocrSettings: {
    capability: '设置',
    label: '本地文字识别',
    storyId: 'acceptance-settings--ocr',
    route: '/settings',
    scenario: 'normal',
    preparation: {
      kind: 'settings',
      section: 'provider',
      domain: 'ocr',
      ready: {
        kind: 'selector',
        selector:
          '#settings-service-panel-ocr:has([data-ocr-provider-id="local-ppocr"][tabindex="0"])',
      },
    },
    checkpoint:
      '两张本地 OCR 卡片、统一部署状态与正式选择；下载状态由组件故事覆盖，原生推理另验',
  },
  speech: {
    capability: '设置',
    label: '语音与采集',
    storyId: 'acceptance-settings--speech',
    route: '/settings',
    scenario: 'normal',
    preparation: { kind: 'settings', section: 'behavior' },
    checkpoint: '语音分组、滑块、数字输入与说明排版',
  },
  memory: {
    capability: '设置',
    label: '面试与记忆',
    storyId: 'acceptance-settings--memory',
    route: '/settings',
    scenario: 'normal',
    preparation: { kind: 'settings', section: 'knowledge-base' },
    checkpoint: '记忆与上下文设置分组及选中状态',
  },
  knowledgeImportAwaitingConfirmation: {
    capability: '设置',
    label: '知识导入待确认预览',
    storyId: 'acceptance-settings--knowledge-import-awaiting-confirmation',
    route: '/settings',
    scenario: 'knowledge-import-awaiting-confirmation',
    preparation: {
      kind: 'settings',
      section: 'knowledge-base',
      ready: {
        kind: 'selector',
        selector: '[data-knowledge-import-preview]',
      },
    },
    checkpoint: '恢复本机合成文档正文、冻结 Embedding 路由与显式确认入口',
  },
  knowledgeImportFailedPartial: {
    capability: '设置',
    label: '知识导入失败（部分确认）',
    storyId: 'acceptance-settings--knowledge-import-failed-partial',
    route: '/settings',
    scenario: 'knowledge-import-failed-partial',
    preparation: {
      kind: 'settings',
      section: 'knowledge-base',
      ready: {
        kind: 'selector',
        selector:
          '[data-testid="knowledge-import-item-a7d9e42a-2c61-48ba-88c1-bc8365b57ff0"]',
      },
    },
    checkpoint: '展示失败任务与已确认块进度，并保留显式重试入口',
  },
  knowledgeImportPaused: {
    capability: '设置',
    label: '知识导入索引已暂停',
    storyId: 'acceptance-settings--knowledge-import-paused',
    route: '/settings',
    scenario: 'knowledge-import-paused',
    preparation: {
      kind: 'settings',
      section: 'knowledge-base',
      ready: {
        kind: 'selector',
        selector:
          '[data-testid="knowledge-import-item-1548a357-bb91-4f92-81a6-9fb2c42c44b8"]',
      },
    },
    checkpoint: '展示持久暂停状态、已确认分块进度与从未确认块继续的正式操作',
  },
  knowledgeSourceReady: {
    capability: '设置',
    label: '知识资料入库完成',
    storyId: 'acceptance-settings--knowledge-source-ready',
    route: '/settings',
    scenario: 'knowledge-source-ready',
    preparation: {
      kind: 'settings',
      section: 'knowledge-base',
      ready: {
        kind: 'selector',
        selector: '[data-testid="knowledge-base-row-story-ready"]',
      },
    },
    checkpoint: '显示已完成资料、真实分块和可展开统计列',
  },
  shortcuts: {
    capability: '设置',
    label: '快捷键',
    storyId: 'acceptance-settings--shortcuts',
    route: '/settings',
    scenario: 'normal',
    preparation: { kind: 'settings', section: 'shortcut' },
    checkpoint: '快捷键分组、等宽文字和编辑操作',
  },
  diagnostics: {
    capability: '设置',
    label: '高级与诊断',
    storyId: 'acceptance-settings--diagnostics',
    route: '/settings',
    scenario: 'normal',
    preparation: { kind: 'settings', section: 'diagnostics' },
    checkpoint: '诊断分组、日志相关设置及表单层次',
  },
  review: {
    capability: '复习与练习',
    label: '计划总览',
    storyId: 'acceptance-review--overview',
    route: '/review',
    scenario: 'normal',
    preparation: { kind: 'ready', target: { kind: 'text', name: '今日安排' } },
    checkpoint: '计划目录、今日队列、历史、趋势与训练路径',
  },
  reviewEmpty: {
    capability: '复习与练习',
    label: '没有复习计划',
    storyId: 'acceptance-review--empty',
    route: '/review',
    scenario: 'normal',
    preparation: {
      kind: 'ready',
      target: {
        kind: 'selector',
        selector: '[data-review-workspace-state="no_plan"]',
      },
    },
    reviewPlanState: 'empty',
    checkpoint: '正式无计划页面及创建入口',
  },
  reviewFailed: {
    capability: '复习与练习',
    label: '计划读取失败',
    storyId: 'acceptance-review--read-failed',
    route: '/review',
    scenario: 'normal',
    preparation: {
      kind: 'ready',
      target: { kind: 'heading', name: '复习计划加载失败' },
    },
    reviewPlanState: 'load-failed',
    checkpoint: '正式读取错误、重试入口及恢复',
  },
  practiceMissing: {
    capability: '复习与练习',
    label: '练习会话不可恢复',
    storyId: 'acceptance-review--practice-missing',
    route: '/review/practice/acceptance-missing',
    scenario: 'normal',
    preparation: {
      kind: 'ready',
      target: { kind: 'text', name: '本轮专注复习无法恢复' },
    },
    checkpoint: '不存在的会话通过正式恢复流程显示错误与返回入口',
  },
  about: {
    capability: '关于',
    label: '关于程序',
    storyId: 'acceptance-about--page',
    route: '/about',
    scenario: 'normal',
    preparation: { kind: 'ready', target: { kind: 'heading', name: '面试舱' } },
    checkpoint: '正式版本与关于页排版；系统更新行为另验收',
  },
} as const satisfies Record<string, AcceptanceScene>;

/** 中文：稳定场景身份，供宿主和 CSF 导出绑定。 */
export type AcceptanceSceneId = keyof typeof ACCEPTANCE_SCENES;

/** 中文：静态 CSF 的生成分组，目录名称和文件身份不另维护手写清单。 */
export const ACCEPTANCE_GROUPS = [
  {
    id: 'acceptance-interview',
    file: 'InterviewAcceptance',
    title: '产品视觉验收/面试工作台',
  },
  {
    id: 'acceptance-settings',
    file: 'SettingsAcceptance',
    title: '产品视觉验收/设置',
  },
  {
    id: 'acceptance-review',
    file: 'ReviewAcceptance',
    title: '产品视觉验收/复习与练习',
  },
  {
    id: 'acceptance-about',
    file: 'AboutAcceptance',
    title: '产品视觉验收/关于',
  },
] as const;

/** 中文：尚未提供可直达场景的能力，不得在 Docs 宣称全量覆盖。 */
export const ACCEPTANCE_GAPS = [
  {
    capability: '本地模型部署',
    reason:
      '首次选择、暂停/取消与全局下载栏已有正式组件Story和交互回归；Full Application已适配部署状态读取，部署前/下载交互仍由组件Story覆盖；真实OSS/多平台安装需单独验收',
  },
  {
    capability: '指定复习计划页面',
    reason: '按计划 ID 直达的正式入口尚无固定场景，计划总览不代替此入口验收',
    entry: { kind: 'route', path: '/review/plans/:planId' },
  },
  { capability: '账户', reason: '已登录、刷新失败及登录处理中场景尚未接入' },
  {
    capability: '上下文',
    reason:
      '文件导入有正式等待 OCR 与共享状态入口；编辑和 AI 提取中、成功及失败仍需专用场景',
  },
  {
    capability: '语音与 AI',
    reason:
      '持续与句窗 STT 已有使用态；AI 生成中、成功返回及服务中断尚需专用场景',
  },
  {
    capability: '复习与练习',
    reason: '正常练习、保存失败、计划生成及部分失败尚需补齐',
  },
  {
    capability: '通知与引导',
    reason: '历史展开、长内容、恢复动作及首次引导尚需固定入口',
  },
  {
    capability: '原生系统',
    reason: '系统窗口、真实权限、硬件、网络及多平台需原生验收',
  },
] as const satisfies readonly AcceptanceCoverageGap[];
