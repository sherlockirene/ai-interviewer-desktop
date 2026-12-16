// 中文：独立呈现通用 BYOK 凭据编辑弹窗，支持设置页与 Storybook 共用。
import type {
  ByokAddFieldBindingKey,
  ByokAddProviderId,
} from 'renderer/features/settings/model/settingsProviderUiRegistry';
import { Modal } from 'renderer/shared/ui/Modal/Modal';
import type { AvailableText } from '../../../types/SettingsProviderSection.types';
import { ByokAddForm } from './ByokAddForm';

/** 中文：通用凭据编辑弹窗的加载、错误和可编辑状态。 */
export type ByokCredentialEditDialogState =
  | 'closed'
  | 'loading'
  | 'error'
  | 'ready';

/** 中文：编辑弹窗完整展示所需的数据与交互，不持有凭据读取逻辑。 */
export type ByokCredentialEditDialogProps = {
  /** 中文：当前编辑弹窗所处状态；closed 时不渲染。 */
  state: ByokCredentialEditDialogState;
  /** 中文：弹窗使用的设置页文案。 */
  text: AvailableText;
  /** 中文：当前凭据所属 Provider。 */
  provider: ByokAddProviderId;
  /** 中文：用户为凭据设置的展示别名。 */
  label: string;
  /** 中文：仅存在于编辑表单内存中的字段草稿。 */
  fieldValues: Partial<Record<ByokAddFieldBindingKey, string>>;
  /** 中文：验证并更新凭据的当前状态。 */
  status: 'idle' | 'validating' | 'success' | 'error';
  /** 中文：可安全展示给用户的错误提示，不得含密钥内容。 */
  errorMessage: string | null;
  /** 中文：正在编辑的精确凭据 ID；仅用于标识编辑模式。 */
  editingCredentialId: string | null;
  /** 中文：新增态更换 Provider 的回调，编辑态表单会禁用此项。 */
  onProviderChange: (
    /** 中文：表单中选中的 Provider 标识。 */
    providerId: ByokAddProviderId
  ) => void;
  /** 中文：更改凭据显示别名。 */
  onLabelChange: (
    /** 中文：用户输入的显示别名。 */
    label: string
  ) => void;
  /** 中文：更新表单中的单个凭据字段草稿。 */
  onFieldValueChange: (
    /** 中文：Provider 与字段名组成的字段绑定键。 */
    bindingKey: ByokAddFieldBindingKey,
    /** 中文：用户输入的字段明文，仅保留在受控编辑状态。 */
    value: string
  ) => void;
  /** 中文：验证并保存凭据编辑。 */
  onSubmit: () => void | Promise<void>;
  /** 中文：关闭弹窗并由所有者清除尚未提交的明文草稿。 */
  onClose: () => void;
};

/** 中文：只负责弹窗视觉状态；读取、验证和持久化都由父级业务流程执行。 */
export const ByokCredentialEditDialog = (
  props: ByokCredentialEditDialogProps
) => {
  const {
    state,
    text,
    provider,
    label,
    fieldValues,
    status,
    errorMessage,
    editingCredentialId,
    onProviderChange,
    onLabelChange,
    onFieldValueChange,
    onSubmit,
    onClose,
  } = props;

  return (
    <Modal
      isOpen={state !== 'closed'}
      title={text.editCredential}
      ariaLabel={text.editCredential}
      closeLabel={text.addByokEditCancel}
      testId="byok-credential-dialog"
      onClose={onClose}
      size="compact"
      mountScope="window"
    >
      {state === 'loading' ? (
        <output
          aria-live="polite"
          className="block w-full px-5 py-6 text-sm text-muted-foreground"
        >
          {text.editCredentialLoading}
        </output>
      ) : null}
      {state === 'error' ? (
        <div className="space-y-4 p-5">
          <p role="alert" className="text-sm text-destructive">
            {errorMessage ?? text.editCredentialLoadFailed}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="h-8 rounded-md border border-[var(--ui-border)] px-3 text-xs text-foreground"
          >
            {text.addByokEditCancel}
          </button>
        </div>
      ) : null}
      {state === 'ready' ? (
        <div className="p-5">
          <ByokAddForm
            text={text}
            provider={provider}
            label={label}
            fieldValues={fieldValues}
            status={status}
            errorMessage={errorMessage}
            editingCredentialId={editingCredentialId}
            onProviderChange={onProviderChange}
            onLabelChange={onLabelChange}
            onFieldValueChange={onFieldValueChange}
            onSubmit={onSubmit}
            onCancel={onClose}
          />
        </div>
      ) : null}
    </Modal>
  );
};
