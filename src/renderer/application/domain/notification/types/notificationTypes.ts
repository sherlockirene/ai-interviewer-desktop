// Shared notification contracts for renderer application message orchestration.
import type { SettingsNavigationTarget } from 'shared/settingsNavigationTarget';

export type NotificationLevel =
  | 'info'
  | 'success'
  | 'warning'
  | 'error'
  | 'fatal';

/** 中文：消息通知中心允许触发的稳定动作标识。 */
export type NotificationActionId =
  | 'go_login'
  | 'open_settings'
  | 'open_screen_capture_settings'
  | 'open_web_purchase'
  | 'retry'
  | 'contact_support'
  | 'request_stt_permission'
  | 'retry_stt_start'
  | 'open_local_models'
  | 'open_session';

/** 中文：可安全保存的通知插值；引用键让能力名也随当前语言重新解析。 */
export type NotificationTranslationValue =
  | string
  | number
  | { /** 中文：引用同命名空间内的另一个翻译键。 */ key: string };

/** 中文：通知显示时解析的本地化文案；只允许保存稳定键与非敏感插值。 */
export type NotificationTranslation = Readonly<{
  /** 中文：notification 命名空间内的稳定翻译键。 */
  key: string;
  /** 中文：翻译插值参数，不得包含密钥、请求正文或凭据标识。 */
  params?: Readonly<Record<string, NotificationTranslationValue>>;
}>;

export type NotificationAction = {
  /** 中文：通知动作的稳定分发标识。 */
  id: NotificationActionId;
  /** 中文：创建时语言下的安全回退文案。 */
  label: string;
  /** 中文：当前语言下解析动作名称的翻译描述。 */
  labelTranslation?: NotificationTranslation;
  /** 中文：打开设置时的安全定位目标；不包含凭据档案 ID 或秘密值。 */
  settingsTarget?: SettingsNavigationTarget;
  /** 中文：关联会话标识，不含回答或请求正文。 */
  sessionId?: string;
};

/** 中文：通知携带的能力路由摘要；只含公开路由标识，不得放凭据值或凭据档案 ID。 */
export type NotificationCapabilityContext = Readonly<{
  /** 中文：发生错误的能力域。 */
  domain: 'ai' | 'embedding' | 'stt' | 'ocr' | 'tts';
  /** 中文：冻结路由中的 Provider 稳定标识。 */
  providerId?: string;
  /** 中文：冻结路由中的 Provider 展示名，不含任何鉴权信息。 */
  providerDisplayName?: string;
  /** 中文：冻结路由中的具体服务标识，例如 STT 的一句话或持续识别服务。 */
  serviceId?: string;
  /** 中文：本次请求冻结的服务来源。 */
  source?: 'byok' | 'server' | 'local';
  /** 中文：错误映射后的稳定原因，不保存原始异常文本。 */
  normalizedReason?: string;
}>;

export type NotificationMessage = {
  id: string;
  level: NotificationLevel;
  code: string;
  reason?: string;
  message: string;
  /** 中文：在 UI 展示时解析通知正文，避免语言切换后保留旧语言。 */
  messageTranslation?: NotificationTranslation;
  action?: NotificationAction;
  secondaryAction?: NotificationAction;
  ttlMs: number | null;
  dedupeKey: string;
  createdAt: number;
  retryContext?: NotificationRetryContext;
  /** 中文：供设置导航定位使用的安全路由摘要；不影响 Binding 或请求执行。 */
  capabilityContext?: NotificationCapabilityContext;
};

export type NotificationRetryContext = {
  kind: 'ai_request';
  question: string;
  cardId?: string;
  clientTraceId?: string;
  requestId?: string;
  generation?: number;
  providerId?: string;
  model?: string;
  source?: 'interview' | 'replay';
  sessionId?: string;
};

export type NotificationInput = {
  level: NotificationLevel;
  code: string;
  reason?: string;
  message: string;
  /** 中文：活动通知与安全历史共用的正文翻译描述。 */
  messageTranslation?: NotificationTranslation;
  action?: NotificationAction;
  secondaryAction?: NotificationAction;
  ttlMs?: number | null;
  dedupeKey?: string;
  retryContext?: NotificationRetryContext;
  /** 中文：供设置导航定位使用的安全路由摘要；不影响 Binding 或请求执行。 */
  capabilityContext?: NotificationCapabilityContext;
};

/** 中文：可在本机恢复的安全记录，不含请求正文或重试上下文。 */
export type NotificationHistoryRecord = Pick<
  NotificationMessage,
  | 'id'
  | 'level'
  | 'code'
  | 'reason'
  | 'message'
  | 'messageTranslation'
  | 'createdAt'
  | 'dedupeKey'
  | 'action'
  | 'secondaryAction'
  | 'capabilityContext'
> & {
  /** 中文：阅读状态，不表示服务问题已解决。 */
  read: boolean;
  /** 中文：同一去重键重复出现的次数。 */
  occurrences: number;
};

export type NotificationState = {
  /** 中文：当前浮动提示，保留即时请求操作上下文。 */
  messages: NotificationMessage[];
  /** 中文：按最近发生时间排列，最多一百条安全历史。 */
  history: NotificationHistoryRecord[];
};

export type NotificationListener = (state: NotificationState) => void;
