// 中文：展示 BYOK 凭据新增/编辑表单，敏感值仅在显式操作后显示。
import { ChevronDown } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  type ByokAddFieldLabelInput,
  createByokAddFieldLabelDictionary,
  createByokAddFieldValueBag,
  getByokAddProviderFieldBindings,
  listByokAddProviderIds,
  resolveByokAddFieldLabel,
  resolveByokAddFieldValue,
  resolveByokAddProviderDisplayName,
} from 'renderer/features/settings/model/settingsProviderUiRegistry';
import type {
  ByokAddFieldBindingKey,
  ByokAddProviderId,
} from 'renderer/features/settings/model/settingsProviderUiRegistry';
import { useSettingsFramePresentation } from 'renderer/features/settings/ui/SettingsPage/SettingsFramePresentationContext';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import { isSensitiveByokCredentialField } from 'shared/secrets/providerCredentialSchema';
import {
  SETTINGS_INPUT_C_XS,
  SETTINGS_SELECT_C_XS,
} from '../../../fieldStyles';
import type { AvailableText } from '../../../types/SettingsProviderSection.types';
import { usePickerPresentation } from './PickerPresentationContext';

type ByokAddFormProps = {
  /** 中文：表单所需的本地化文案。 */
  text: Pick<
    AvailableText,
    | 'addByokProviderLabel'
    | 'addByokProviderOptions'
    | 'addByokLabelInput'
    | 'addByokLabels'
    | 'addByokSubmit'
    | 'addByokUpdateSubmit'
    | 'addByokEditCancel'
    | 'showSecret'
    | 'hideSecret'
    | 'addByokStatusIdle'
    | 'addByokStatusValidating'
    | 'addByokStatusSuccess'
    | 'addByokStatusError'
  >;
  /** 中文：当前表单使用的 Provider；编辑时由父层锁定。 */
  provider: ByokAddProviderId;
  /** 中文：用户可选填写的凭据别名。 */
  label: string;
  /** 中文：按字段绑定键保存的短暂明文草稿。 */
  fieldValues: Partial<Record<ByokAddFieldBindingKey, string>>;
  /** 中文：本次验证与持久化状态。 */
  status: 'idle' | 'validating' | 'success' | 'error';
  /** 中文：面向用户展示的验证错误；不得包含密钥值。 */
  errorMessage: string | null;
  /** 中文：编辑既有凭据时的精确 ID；新增时为空。 */
  editingCredentialId: string | null;
  /** 中文：用户更换新增表单中的 Provider。 */
  onProviderChange: (
    /** 中文：用户在新增模式下选定的 BYOK Provider。 */
    providerId: ByokAddProviderId
  ) => void;
  /** 中文：用户更改显示别名。 */
  onLabelChange: (
    /** 中文：用户输入的凭据卡片显示名称。 */
    label: string
  ) => void;
  /** 中文：用户更改某个 Provider 字段的表单草稿。 */
  onFieldValueChange: (
    /** 中文：字段所属 Provider 与字段名组成的稳定绑定键。 */
    bindingKey: ByokAddFieldBindingKey,
    /** 中文：用户本次输入的字段值。 */
    value: string
  ) => void;
  /** 中文：验证表单并创建或更新安全凭据。 */
  onSubmit: () => void | Promise<void>;
  /** 中文：放弃编辑并清除尚未提交的密钥草稿。 */
  onCancel: () => void;
};

/** 中文：统一承载新增和编辑 BYOK 凭据的受控表单，不读取全局明文设置。 */
export const ByokAddForm = ({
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
  onCancel,
}: ByokAddFormProps) => {
  const [visibleSecretFields, setVisibleSecretFields] = useState<Set<string>>(
    () => new Set()
  );
  const [localProviderPickerOpen, setLocalProviderPickerOpen] = useState(false);
  const framePresentation = useSettingsFramePresentation();
  const isProviderPickerOpen =
    framePresentation?.byokProviderPickerOpen ?? localProviderPickerOpen;
  const setProviderPickerOpen = (next: boolean) => {
    if (framePresentation?.byokProviderPickerOpen !== undefined) return;
    setLocalProviderPickerOpen(next);
  };
  const pickerPresentation = usePickerPresentation();
  const providerFields = getByokAddProviderFieldBindings(provider);
  const labelDictionary = createByokAddFieldLabelDictionary(
    text.addByokLabels as ByokAddFieldLabelInput
  );
  const valueBag = createByokAddFieldValueBag(fieldValues);
  const statusLabel =
    status === 'validating'
      ? text.addByokStatusValidating
      : status === 'success'
        ? text.addByokStatusSuccess
        : status === 'error'
          ? text.addByokStatusError
          : text.addByokStatusIdle;
  const providerLabel =
    text.addByokProviderOptions[provider] ??
    resolveByokAddProviderDisplayName(provider);

  useEffect(() => {
    setVisibleSecretFields(new Set());
  }, [editingCredentialId, provider]);

  return (
    <fieldset
      disabled={status === 'validating'}
      className="m-0 min-w-0 border-0 p-0 mt-2 space-y-2"
      data-testid="byok-add-form"
    >
      <div className="flex flex-col gap-1">
        <span className="select-text text-[length:var(--ui-font-size-11px)] text-muted-foreground">
          {text.addByokProviderLabel}
        </span>
        {pickerPresentation === 'visible-options' ? (
          <div
            className="relative"
            onBlur={event => {
              if (
                !event.currentTarget.contains(
                  event.relatedTarget as Node | null
                )
              ) {
                setProviderPickerOpen(false);
              }
            }}
          >
            <button
              type="button"
              data-testid="byok-provider-trigger"
              aria-label={text.addByokProviderLabel}
              aria-haspopup="listbox"
              aria-expanded={isProviderPickerOpen}
              disabled={Boolean(editingCredentialId) || status === 'validating'}
              onClick={() => setProviderPickerOpen(!isProviderPickerOpen)}
              className={`${SETTINGS_SELECT_C_XS} ${UI_SURFACE.textPrimary} flex items-center justify-between gap-2 text-left`}
            >
              <span className="min-w-0 flex-1 truncate">{providerLabel}</span>
              <ChevronDown
                aria-hidden
                className={`h-3 w-3 shrink-0 text-muted-foreground transition-transform ${isProviderPickerOpen ? 'rotate-180' : ''}`}
              />
            </button>
            {isProviderPickerOpen ? (
              <div
                data-testid="byok-provider-options"
                // biome-ignore lint/a11y/useSemanticElements: 自定义选项层必须在 Remotion/Storybook 中可见，原生 select 弹层不可捕获
                role="listbox"
                aria-label={text.addByokProviderLabel}
                tabIndex={-1}
                className="absolute left-0 top-full z-50 mt-1 max-h-52 w-full overflow-y-auto rounded-md border border-[var(--ui-input-border)] bg-[var(--ui-surface-popover)] p-1.5 shadow-lg shadow-[var(--ui-panel-shadow)]"
              >
                {listByokAddProviderIds().map(providerId => (
                  <button
                    key={providerId}
                    type="button"
                    // biome-ignore lint/a11y/useSemanticElements: 自定义 listbox 使用实际可点击按钮作为选项
                    role="option"
                    aria-selected={providerId === provider}
                    data-testid={`byok-provider-option-${providerId}`}
                    onClick={() => {
                      onProviderChange(providerId);
                      setProviderPickerOpen(false);
                    }}
                    className={`w-full rounded px-2 py-1.5 text-left text-xs transition-colors hover:bg-[var(--ui-neutral-hover)] ${providerId === provider ? 'text-foreground' : 'text-foreground/80'}`}
                  >
                    {text.addByokProviderOptions[providerId] ??
                      resolveByokAddProviderDisplayName(providerId)}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          <select
            className={`${SETTINGS_SELECT_C_XS} ${UI_SURFACE.textPrimary}`}
            value={provider}
            disabled={Boolean(editingCredentialId) || status === 'validating'}
            onChange={event =>
              onProviderChange(event.target.value as ByokAddProviderId)
            }
          >
            {listByokAddProviderIds().map(providerId => (
              <option key={providerId} value={providerId}>
                {text.addByokProviderOptions[providerId] ??
                  resolveByokAddProviderDisplayName(providerId)}
              </option>
            ))}
          </select>
        )}
      </div>
      <label className="flex flex-col gap-1">
        <span className="select-text text-[length:var(--ui-font-size-11px)] text-muted-foreground">
          {text.addByokLabelInput}
        </span>
        <input
          className={`${SETTINGS_INPUT_C_XS} ${UI_SURFACE.textPrimary}`}
          value={label}
          onChange={event => onLabelChange(event.target.value)}
        />
      </label>
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {providerFields.map(fieldBinding => {
          const isSecret = isSensitiveByokCredentialField(fieldBinding.field);
          const isVisible = visibleSecretFields.has(fieldBinding.field);
          const inputType = isSecret && !isVisible ? 'password' : 'text';
          return (
            <label
              key={fieldBinding.bindingKey}
              className="flex flex-col gap-1"
            >
              <span className="select-text text-[length:var(--ui-font-size-11px)] text-muted-foreground">
                {resolveByokAddFieldLabel(
                  fieldBinding.labelToken,
                  labelDictionary
                )}
              </span>
              <span className="flex gap-1">
                <input
                  data-testid={`byok-field-${fieldBinding.bindingKey.replace('.', '-')}`}
                  type={inputType}
                  className={`min-w-0 flex-1 ${SETTINGS_INPUT_C_XS} ${UI_SURFACE.textPrimary}`}
                  value={resolveByokAddFieldValue(
                    fieldBinding.bindingKey,
                    valueBag
                  )}
                  autoComplete="off"
                  onChange={event =>
                    onFieldValueChange(
                      fieldBinding.bindingKey,
                      event.target.value
                    )
                  }
                />
                {isSecret ? (
                  <button
                    type="button"
                    data-testid={`byok-secret-toggle-${fieldBinding.field}`}
                    aria-label={isVisible ? text.hideSecret : text.showSecret}
                    onClick={() =>
                      setVisibleSecretFields(current => {
                        const next = new Set(current);
                        if (next.has(fieldBinding.field)) {
                          next.delete(fieldBinding.field);
                        } else {
                          next.add(fieldBinding.field);
                        }
                        return next;
                      })
                    }
                    className={`shrink-0 rounded-md border border-[var(--ui-border)] px-2 text-[length:var(--ui-font-size-10px)] ${UI_SURFACE.textPrimary}`}
                  >
                    {isVisible ? text.hideSecret : text.showSecret}
                  </button>
                ) : null}
              </span>
            </label>
          );
        })}
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          data-testid="byok-add-submit"
          onClick={() => void onSubmit()}
          disabled={status === 'validating'}
          className={`h-8 rounded-md border border-[var(--ui-selected-border)] bg-[var(--ui-selected-surface)] px-3 text-xs font-medium ${UI_SURFACE.textPrimary} transition hover:bg-[var(--ui-selected-surface)]`}
        >
          {editingCredentialId ? text.addByokUpdateSubmit : text.addByokSubmit}
        </button>
        <button
          type="button"
          data-testid="byok-add-cancel"
          onClick={onCancel}
          disabled={status === 'validating'}
          className={`h-8 rounded-md border border-[var(--ui-border)] px-3 text-xs ${UI_SURFACE.textPrimary}`}
        >
          {text.addByokEditCancel}
        </button>
        {status !== 'idle' ? (
          <span
            data-testid="byok-add-status"
            className="select-text text-[length:var(--ui-font-size-11px)] text-muted-foreground"
          >
            {statusLabel}
          </span>
        ) : null}
      </div>
      {errorMessage ? (
        <p role="alert" className="select-text text-xs text-destructive">
          {errorMessage}
        </p>
      ) : null}
    </fieldset>
  );
};
