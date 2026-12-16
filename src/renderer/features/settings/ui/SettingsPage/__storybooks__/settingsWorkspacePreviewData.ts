// 中文：整页视觉预览的分类和虚构设置数据，不作为正式配置或默认值。
/** 中文：预览导航的分类身份。 */
export type PreviewCategoryId =
  | 'general'
  | 'ai'
  | 'voice'
  | 'memory'
  | 'shortcuts'
  | 'advanced'
  | 'account';

/** 中文：一个预览设置项，仅描述视觉控件和示例值。 */
export interface PreviewSetting {
  /** 中文：用于预览状态和搜索定位的稳定标识。 */
  id: string;
  /** 中文：用户可见名称。 */
  label: string;
  /** 中文：控件对应的交互类型。 */
  kind: 'switch' | 'select' | 'range' | 'value' | 'shortcut' | 'number';
  /** 中文：仅保存于原型内存的初始值。 */
  initial: string | number | boolean;
  /** 中文：选择控件的示例选项。 */
  options?: readonly string[];
  /** 中文：为必要的决策提供简短说明。 */
  help?: string;
  /** 中文：数字控件下限，演示沿用正式参数的基本约束。 */
  min?: number;
  /** 中文：紧邻数字展示的单位，不写入数值状态。 */
  unit?: string;
}

/** 中文：页面内同一目的的设置分组。 */
export interface PreviewGroup {
  /** 中文：分组标识，用于精细参数展开。 */
  id: string;
  /** 中文：用户目的对应的分类。 */
  category: PreviewCategoryId;
  /** 中文：分组标题。 */
  title: string;
  /** 中文：只有精细分组默认折叠。 */
  advanced?: boolean;
  /** 中文：精细设置收起时仍可见的摘要。 */
  summary?: string;
  /** 中文：设置行。 */
  settings: readonly PreviewSetting[];
}

/** 中文：侧栏显示顺序与各页简短说明。 */
export const PREVIEW_CATEGORIES = [
  {
    id: 'general',
    label: '通用与外观',
    description: '让窗口适合你的使用习惯。',
  },
  {
    id: 'ai',
    label: 'AI 服务',
    description: '选择服务与模型，需要时再调整参数。',
  },
  { id: 'voice', label: '语音与采集', description: '调整语音识别和提交方式。' },
  {
    id: 'memory',
    label: '面试与记忆',
    description: '让回答结合面试资料与已有记录。',
  },
  {
    id: 'shortcuts',
    label: '快捷键',
    description: '在面试过程中快速完成常用操作。',
  },
  {
    id: 'advanced',
    label: '高级与诊断',
    description: '按需调整性能，或排查遇到的问题。',
  },
  { id: 'account', label: '账户', description: '管理登录、套餐与账户余额。' },
] as const;

/** 中文：文案与演示值集中保存，避免 JSX 内散落可见文字。 */
export const PREVIEW_TEXT = {
  title: '设置',
  app: '面试舱',
  search: '搜索设置',
  clearSearch: '清除搜索',
  searchTitle: '搜索结果',
  searchDescription: '选择一项，直接进入对应设置。',
  noResults: '没有找到相关设置',
  noResultsHelp: '试试“语音”“透明度”或“超时”。',
  recommended: '推荐配置',
  customized: '已自定义',
  accountName: '演示账户',
  accountPlan: 'Pro 套餐',
  accountEmail: 'preview@example.com',
  signedOut: '尚未登录',
  accountLoading: '正在读取账户信息…',
  accountError: '账户信息暂时无法读取',
  retry: '重新检测',
  logout: '退出登录',
  login: '登录账户',
  permissionTitle: '系统音频需要额外授权',
  permissionDescription:
    '使用麦克风不受影响；采集系统音频时需要录屏与系统录音权限。',
  permissionAction: '查看权限说明',
  permissionHelp:
    '请在系统设置的“隐私与安全性”中确认当前应用的权限。授权后回到主界面启动语音识别。',
  voiceSourceHint: '对方与己方音频设备在主界面选择。',
  aiTabText: '文本模型',
  aiTabs: {
    text: '文本模型',
    stt: '语音转文本',
    embedding: 'Embedding',
    ocr: 'OCR',
  },
  voiceServiceTitle: '识别服务',
  voiceServiceHint: '服务选择与 BYOK 凭据统一在 AI 服务中管理。',
  voiceServiceAction: '管理识别服务',
  previewHint: '视觉预览 · 示例设置仅在本页面生效',
  decrease: '减少',
  increase: '增加',
} as const;

export const PREVIEW_GROUPS: readonly PreviewGroup[] = [
  {
    id: 'window',
    category: 'general',
    title: '显示与窗口',
    settings: [
      {
        id: 'always-on-top',
        label: '窗口置顶',
        kind: 'switch',
        initial: false,
        help: '在其他窗口上方显示面试舱。',
      },
      { id: 'opacity', label: '窗口不透明度', kind: 'range', initial: 85 },
    ],
  },
  {
    id: 'preferences',
    category: 'general',
    title: '使用偏好',
    settings: [
      {
        id: 'language',
        label: '界面语言',
        kind: 'select',
        initial: '跟随系统',
        options: ['跟随系统', '简体中文', 'English'],
      },
      {
        id: 'quit-confirm',
        label: '退出前确认',
        kind: 'switch',
        initial: true,
      },
    ],
  },
  {
    id: 'commit',
    category: 'voice',
    title: '提交方式',
    settings: [
      {
        id: 'silence',
        label: '停顿后提交',
        kind: 'select',
        initial: '0.9 秒',
        options: ['0.6 秒', '0.9 秒', '1.2 秒', '1.5 秒'],
      },
      {
        id: 'min-chars',
        label: '最少识别字符',
        kind: 'number',
        initial: 6,
        min: 1,
        unit: '个',
      },
    ],
  },
  {
    id: 'audio-fine',
    category: 'voice',
    title: '精细音频参数',
    advanced: true,
    summary: '推荐配置',
    settings: [
      {
        id: 'sentence-window',
        label: '一句话音频窗口',
        kind: 'select',
        initial: '60 秒',
        options: ['15 秒', '30 秒', '60 秒'],
      },
      {
        id: 'trim-silence',
        label: '去除开头静音',
        kind: 'switch',
        initial: true,
      },
      {
        id: 'vad',
        label: '语音活动检测',
        kind: 'select',
        initial: 'Energy',
        options: ['Energy', 'Silero'],
      },
    ],
  },
  {
    id: 'context',
    category: 'memory',
    title: '面试资料',
    settings: [
      {
        id: 'interview-context',
        label: '结合简历与岗位',
        kind: 'switch',
        initial: true,
      },
      {
        id: 'auto-extract',
        label: '自动提取面试资料',
        kind: 'switch',
        initial: true,
      },
    ],
  },
  {
    id: 'memory',
    category: 'memory',
    title: '近期对话',
    settings: [
      {
        id: 'short-memory',
        label: '使用近期对话',
        kind: 'switch',
        initial: true,
      },
      {
        id: 'recent-count',
        label: '近期对话轮数',
        kind: 'number',
        initial: 3,
        min: 1,
        unit: '轮',
      },
    ],
  },
  {
    id: 'long-term-memory',
    category: 'memory',
    title: '长期记忆',
    settings: [
      {
        id: 'long-memory',
        label: '使用长期记忆',
        kind: 'switch',
        initial: false,
        help: '从已有面试记录中检索相关内容。',
      },
      {
        id: 'recall-count',
        label: '长期记忆召回数量',
        kind: 'number',
        initial: 3,
        min: 1,
        unit: '条',
      },
    ],
  },
  {
    id: 'knowledge',
    category: 'memory',
    title: '知识库',
    settings: [
      {
        id: 'interview-library',
        label: '面试记录',
        kind: 'value',
        initial: '自动积累',
      },
      {
        id: 'file-library',
        label: '已导入资料',
        kind: 'value',
        initial: '2 个知识库',
      },
    ],
  },
  {
    id: 'interview-keys',
    category: 'shortcuts',
    title: '面试操作',
    settings: [
      {
        id: 'stt-key',
        label: '开始或停止语音识别',
        kind: 'shortcut',
        initial: '⇧ ⌘ S',
      },
      {
        id: 'ocr-key',
        label: '截图后提问',
        kind: 'shortcut',
        initial: '⇧ ⌘ X',
      },
      { id: 'send-key', label: '发送问题', kind: 'shortcut', initial: '⌘ ↵' },
    ],
  },
  {
    id: 'window-keys',
    category: 'shortcuts',
    title: '窗口操作',
    settings: [
      {
        id: 'show-key',
        label: '显示或隐藏窗口',
        kind: 'shortcut',
        initial: '⇧ ⌘ O',
      },
    ],
  },
  {
    id: 'performance',
    category: 'advanced',
    title: '流式输出',
    settings: [
      { id: 'adaptive', label: '自适应刷新', kind: 'switch', initial: true },
      {
        id: 'stream-mode',
        label: '刷新策略',
        kind: 'select',
        initial: '平衡',
        options: ['平衡', '低延迟', '节能'],
      },
    ],
  },
  {
    id: 'request-fine',
    category: 'advanced',
    title: '请求与性能参数',
    advanced: true,
    summary: '推荐配置',
    settings: [
      {
        id: 'request-timeout',
        label: 'AI 请求超时',
        kind: 'select',
        initial: '120 秒',
        options: ['60 秒', '120 秒', '300 秒'],
      },
      {
        id: 'body-interval',
        label: '正文刷新间隔',
        kind: 'select',
        initial: '30 毫秒',
        options: ['16 毫秒', '30 毫秒', '60 毫秒'],
      },
      {
        id: 'reasoning-interval',
        label: '思考刷新间隔',
        kind: 'select',
        initial: '50 毫秒',
        options: ['30 毫秒', '50 毫秒', '100 毫秒'],
      },
    ],
  },
  {
    id: 'diagnostics',
    category: 'advanced',
    title: '诊断',
    settings: [
      {
        id: 'debug-log',
        label: '诊断日志',
        kind: 'switch',
        initial: false,
        help: '排查问题时开启，日常使用无需调整。',
      },
    ],
  },
  {
    id: 'account-info',
    category: 'account',
    title: '账户信息',
    settings: [
      {
        id: 'email',
        label: '账户邮箱',
        kind: 'value',
        initial: 'preview@example.com',
      },
      { id: 'plan', label: '当前套餐', kind: 'value', initial: 'Pro' },
      { id: 'balance', label: '可用余额', kind: 'value', initial: '¥ 128.30' },
    ],
  },
  {
    id: 'account-preferences',
    category: 'account',
    title: '登录偏好',
    settings: [
      {
        id: 'remember-login',
        label: '在此设备记住登录',
        kind: 'switch',
        initial: true,
      },
    ],
  },
];
