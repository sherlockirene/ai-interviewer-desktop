/** 中文：云端卡片现有输入契约，供纯投影与动作适配复用。 */
import type { ProviderHealthState } from 'renderer/store/settings/settingsStoreDefaults';
import type { AppErrorCode } from 'shared/appError';
import type { ByokSecretCredentialSummary } from 'shared/secrets/types';

export type RemoteCapabilityCardInput = {
  /** 中文：当前适配器已接入的远程能力域，不限制公共卡片协议扩展。 */
  domain: 'ai' | 'embedding' | 'tts';
  /** 中文：当前设置快照中的服务商身份，不由模型名称推断。 */
  providerId: string;
  /** 中文：同一服务商提供多个能力服务时的独立身份。 */
  serviceId?: string;
  /** 中文：已本地化的服务商显示名称。 */
  providerName: string;
  /** 中文：原设置页文案映射；字段、校验、凭据操作均沿用原语义。 */
  text: {
    selected: string;
    select: string;
    modelLabel: string;
    modelPlaceholder: string;
    modelSearchPlaceholder: string;
    modelSearchNoResults: string;
    modelRequiredHint: string;
    revalidate: string;
    delete: string;
    byokKeyLabel: string;
    byokKeyEmpty: string;
    byokKeyCopy: string;
    byokKeyDelete: string;
    /** 中文：当前 BYOK 凭据的统一编辑入口文案。 */
    editCredential: string;
    lastValidated: string;
    remove: string;
    /** 中文：批量移除或删除凭据时显示的进行中状态。 */
    removePending: string;
    /** 中文：凭据删除失败时显示的可恢复错误提示。 */
    removeFailed: string;
    removeByokHint: string;
    invalidReasons: Record<string, string>;
    modelErrorMessages: Record<AppErrorCode, string>;
    providerModelErrorMessages?: Partial<
      Record<string, Partial<Record<AppErrorCode, string>>>
    >;
  };
  /** 中文：唯一设置真相源投影的正式选中状态。 */
  isSelected: boolean;
  /** 中文：当前展示的云端来源。 */
  source: 'byok' | 'server';
  /** 中文：实际允许的来源组合，不根据账号名称猜测。 */
  sourceCapabilities: { byok: boolean; server: boolean };
  /** 中文：当前来源和凭据下的真实模型目录。 */
  modelOptions: string[];
  /** 中文：当前设置或草稿中已选择的模型身份。 */
  selectedModel: string;
  /** 中文：只含别名和脱敏信息的凭据摘要，禁止传入密钥明文。 */
  byokKeySummaries: readonly ByokSecretCredentialSummary[];
  /** 中文：与当前档案一起冻结的精确凭据身份。 */
  selectedByokKeyId: string;
  /** 中文：与 selectedByokKeyId 同一设置快照中的精确安全存储档案。 */
  selectedByokSecretsProfileId: string;
  /** 中文：真实验证时间，缺失时不显示占位记录。 */
  lastValidatedAt: number | null;
  /** 中文：当前能力配置错误，保留原有错误映射优先级。 */
  errorCode: AppErrorCode | null;
  /** 中文：原验证健康快照，不等同于卡片是否已选中。 */
  health?: ProviderHealthState | null;
  /** 中文：兼容原调用契约，公共骨架统一管理视觉，忽略旧样式输入。 */
  availableCardBase: string;
  /** 中文：兼容原选中样式输入，公共骨架统一消费主题 token。 */
  availableCardSelected: string;
  /** 中文：兼容原异常样式输入，异常通过公共状态模块呈现。 */
  availableCardError?: string;
  /** 中文：把当前服务商身份和目标来源交还原设置动作。 */
  onSourceChange: (providerId: string, source: 'byok' | 'server') => void;
  /** 中文：将当前服务商与目标模型身份交还原设置动作。 */
  onModelChange: (providerId: string, value: string) => void;
  /** 中文：只切换当前服务商的凭据草稿，不创建凭据。 */
  onByokKeySelect: (providerId: string, keyId: string) => void;
  /** 中文：复用原凭据复制入口，并保留真实异步结果。 */
  onByokKeyCopy?: (providerId: string) => void | Promise<void>;
  /** 中文：复用当前精确凭据的删除入口，与批量移除分开。 */
  onByokKeyDelete: (providerId: string) => void | Promise<void>;
  /** 中文：在统一凭据弹窗中编辑当前选中的精确 BYOK 凭据。 */
  onCredentialEdit?: NonNullable<
    import('./cardShared').AiProviderCardProps['onCredentialEdit']
  >;
  /** 中文：复用原选择门禁，组件不能乐观修改正式路由。 */
  onSelect: (providerId: string) => void;
  /** 中文：移除 Provider 的 BYOK 凭据；等待和错误状态由此公共卡片处理。 */
  onRemove: (providerId: string) => void | Promise<void>;
  /** 中文：仅触发当前服务商原有的重新验证流程。 */
  onRevalidate?: (providerId: string) => void | Promise<void>;
  /** 中文：上游决定可选性，公共卡片只展示与阻止点击。 */
  selectionDisabled?: boolean;
  /** 中文：原业务验收需要的非敏感定位属性。 */
  dataAttribute?: {
    name:
      | 'data-provider-id'
      | 'data-embedding-provider-id'
      | 'data-tts-provider-id';
    value: string;
  };
};

/** 中文：TTS 专属模块只组合音色和恢复操作，不能传入其他能力域。 */
interface TtsCardModule {
  /** 中文：正式音色目录和试听状态。 */
  voice: import('./capability/capabilityCardTypes').CardVoice;
  /** 中文：该服务独立的配置状态。 */
  status?: import('./capability/capabilityCardTypes').CardStatus;
  /** 中文：该模块允许的恢复动作。 */
  actions: readonly import('./capability/capabilityCardTypes').CardAction[];
  /** 中文：转交原能力回调，不承载推理与播放。 */
  onIntent: (
    intent: import('./capability/capabilityCardTypes').CapabilityCardIntent
  ) => void;
}
/** 中文：来源适配复用业务输入，能力模块使用判别联合约束组合。 */
export type RemoteCapabilityProviderCardProps = Omit<
  RemoteCapabilityCardInput,
  'domain'
> &
  (
    | { domain: 'tts'; tts?: TtsCardModule }
    | { domain: 'ai' | 'embedding'; tts?: never }
  );
