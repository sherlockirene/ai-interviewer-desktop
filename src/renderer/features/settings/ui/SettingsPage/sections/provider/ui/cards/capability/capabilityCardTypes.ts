/** 中文：通用卡片的受约束展示协议；来源与能力组合不包含 Provider 实例或秘密。 */
import type {
  CapabilityDomain,
  CapabilitySource,
} from 'shared/capabilities/capabilitySelection';

export interface CardAction {
  /** 中文：交给既有动作适配层的不透明动作身份。 */
  id: string;
  /** 中文：本地化操作名称。 */
  label: string;
  /** 中文：统一的视觉层级。 */
  variant: 'primary' | 'secondary' | 'quiet';
  /** 中文：语义图标，不能由模型名称推断。 */
  icon?:
    | 'edit'
    | 'play'
    | 'stop'
    | 'download'
    | 'pause'
    | 'refresh'
    | 'trash'
    | 'copy'
    | 'external';
  /** 中文：上游决定当前动作是否可执行。 */
  disabled?: boolean;
  /** 中文：上游已发起的异步操作。 */
  pending?: boolean;
  /** 中文：是否为需要明确提示的破坏性操作。 */
  destructive?: boolean;
  /** 中文：当前动作失败后的本地化恢复提示，不展示底层异常或秘密。 */
  failureMessage?: string;
  /** 中文：沿用业务验收定位身份，不参与视觉或行为判定。 */
  testId?: string;
}

export interface CardStatus {
  /** 中文：简短的本地化状态。 */
  label: string;
  /** 中文：独立于选择和来源的状态语义。 */
  tone: 'neutral' | 'success' | 'warning';
  /** 中文：按需展开的完整原因，不作为常驻解释段落。 */
  detail?: string;
}

export interface CardFieldBase {
  /** 中文：提交字段意图时使用的稳定身份。 */
  id: string;
  /** 中文：字段的本地化名称。 */
  label: string;
  /** 中文：已有规则允许的邻近字段操作，例如编辑凭据。 */
  actions?: readonly CardAction[];
}

export interface CardChoiceField extends CardFieldBase {
  /** 中文：通用值/名称选项，不决定所属能力或来源。 */
  kind: 'choice';
  /** 中文：当前已投影的选项身份，不携带密钥。 */
  value: string;
  /** 中文：只包含可显示的名称或脱敏摘要。 */
  options: readonly { value: string; label: string }[];
  /** 中文：上游冻结或忙碌时禁止修改。 */
  disabled?: boolean;
}

export interface CardValueField extends CardFieldBase {
  /** 中文：固定值只读展示，不伪造可切换目录。 */
  kind: 'value';
  /** 中文：安全、可复制的显示文本。 */
  value: string;
}

export interface CardCatalogField extends CardFieldBase {
  /** 中文：复用已有可搜索模型目录控件。 */
  kind: 'catalog';
  /** 中文：当前模型身份。 */
  value: string;
  /** 中文：当前来源下的模型目录。 */
  options: string[];
  /** 中文：仅用于显示的模型名映射；提交时仍使用原始模型 ID。 */
  displayNames?: Readonly<Record<string, string>>;
  /** 中文：已保存模型暂不在有效目录内，保留展示而禁止重选。 */
  unavailable?: boolean;
}

export type CardField = CardChoiceField | CardValueField | CardCatalogField;

export interface CardDeployment {
  /** 中文：不含域限制的资源阶段身份，仅用于展示和调试。 */
  phase: string;
  /** 中文：资源阶段对应的短状态。 */
  status: CardStatus;
  /** 中文：当前模型资源体积。 */
  sizeLabel: string;
  /** 中文：只有真实存在进度数据时才展示进度条。 */
  progress?: { value: number; max: number; label: string };
  /** 中文：由共享资源状态投影提供的允许动作，组件不重新推导。 */
  actions: readonly CardAction[];
}

/** 中文：来源模块约束合法信息，避免 Local 显示凭据或云端显示本地部署。 */
export type CardAccess =
  | {
      kind: 'byok';
      credential?: CardChoiceField | CardValueField;
      deployment?: never;
      authorization?: never;
    }
  | {
      kind: 'server';
      credential?: never;
      deployment?: never;
      authorization?: never;
    }
  | {
      kind: 'local';
      credential?: never;
      deployment?: CardDeployment;
      authorization?: { status: CardStatus; action?: CardAction };
    };

export interface CardVoice {
  /** 中文：音色字段复用普通选项控件。 */
  field: CardChoiceField;
  /** 中文：可用的试听或停止操作；不发起真实合成。 */
  preview?: CardAction;
  /** 中文：试听等待/播放的短反馈。 */
  statusLabel?: string;
}

export interface CardCommonView {
  /** 中文：既有 Binding/卡片身份，渲染器不解析。 */
  id: string;
  /** 中文：Provider 或本地固定模型的显示名。 */
  title: string;
  /** 中文：业务验收所需的非敏感定位属性。 */
  attributes?: Readonly<Record<`data-${string}`, string | boolean>>;
  /** 中文：需要区分的服务名称。 */
  subtitle?: string;
  /** 中文：该服务实际可切换的来源。 */
  sourceOptions: readonly {
    /** 中文：可切换的来源身份。 */ value: CapabilitySource;
    /** 中文：来源的显示名。 */ label: string;
    /** 中文：运行中锁定等既有条件禁止切换。 */ disabled?: boolean;
  }[];
  /** 中文：选中、可见与禁用互相独立，由设置投影提供。 */
  selection: {
    /** 中文：不同业务入口沿用的选择按钮定位身份。 */
    testId?: string;
    selected: boolean;
    visible: boolean;
    disabled?: boolean;
    reason?: string;
  };
  /** 中文：所有能力域均可提供的实际模型或参数字段。 */
  fields: readonly CardField[];
  /** 中文：由来源判别联合约束的访问模块。 */
  access: CardAccess;
  /** 中文：持久配置或服务健康状态，独立于选中身份。 */
  status?: CardStatus;
  /** 中文：有效的验证时间等低优先级信息，缺失时省略。 */
  footnote?: string;
  /** 中文：当前必要的恢复或验证动作。 */
  footerActions?: readonly CardAction[];
  /** 中文：低频或破坏性动作，只出现在底部菜单。 */
  menuActions?: readonly CardAction[];
}

/** 中文：能力层约束试听只属于语音合成；五域仍共用同一骨架。 */
export type CapabilityCardView = CardCommonView &
  (
    | { domain: 'tts'; voice?: CardVoice }
    | { domain: Exclude<CapabilityDomain, 'tts'>; voice?: never }
  );

/** 中文：展示层只提交用户意图，不写 Store 或调用 Provider。 */
export type CapabilityCardIntent = { cardId: string } & (
  | { type: 'select' }
  | { type: 'source'; value: CapabilitySource }
  | { type: 'field'; fieldId: string; value: string }
  | { type: 'action'; actionId: string }
);

export interface CapabilityCardCopy {
  /** 中文：公共控件的本地化文案，实验阶段由画廊提供。 */
  select: string;
  /** 中文：已选操作的本地化名称。 */
  selected: string;
  /** 中文：来源控件的无障碍名称。 */
  source: string;
  /** 中文：底部更多操作的无障碍名称。 */
  more: string;
  /** 中文：模型未选时的占位提示。 */
  modelPlaceholder: string;
  /** 中文：长模型目录的搜索提示。 */
  searchPlaceholder: string;
  /** 中文：目录无匹配结果的提示。 */
  noResults: string;
  /** 中文：展开配置原因的操作名称。 */
  details: string;
  /** 中文：未提供动作专属提示时的安全失败文案。 */
  actionFailed?: string;
  /** 中文：后台操作的等待提示。 */
  pending?: string;
}

export interface CapabilityCardProps {
  /** 中文：已经过来源/能力规则投影的安全展示数据。 */
  view: CapabilityCardView;
  /** 中文：公共控件文案。 */
  copy: CapabilityCardCopy;
  /** 中文：原业务或实验内存适配层接收用户意图。 */
  onIntent: (intent: CapabilityCardIntent) => void | Promise<void>;
}
