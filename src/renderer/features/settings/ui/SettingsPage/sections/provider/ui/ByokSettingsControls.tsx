import { Plus } from 'lucide-react';
// 中文：凭据新增和档案管理的展示编排，复用既有表单、安全摘要及设置动作。
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ByokAddProviderId } from 'renderer/features/settings/model/settingsProviderUiRegistry';
import { Modal } from 'renderer/shared/ui/Modal/Modal';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import {
  SETTINGS_INPUT_C_XS,
  SETTINGS_SELECT_C_XS,
} from '../../../fieldStyles';
import type { SettingsProviderSectionProps } from '../../../types/SettingsProviderSection.types';
import { ByokAddForm } from './ByokAddForm';
import { ByokCredentialManager } from './ByokCredentialManager';

/** 中文：沿用设置区的数据及回调契约，仅增加展示形态和开闭控制。 */
interface ByokSettingsControlsProps
  extends Required<
    Pick<
      SettingsProviderSectionProps,
      | 'text'
      | 'byokProfiles'
      | 'byokActiveProfileId'
      | 'byokProfileError'
      | 'onByokActiveProfileChange'
      | 'onByokProfileCreate'
      | 'onByokProfileRename'
      | 'onByokProfileDelete'
      | 'byokCredentialSummariesByProvider'
      | 'onByokCredentialEdit'
      | 'byokAddLabel'
      | 'byokAddFieldValues'
      | 'byokAddStatus'
      | 'byokAddErrorMessage'
      | 'editingCredentialId'
      | 'onByokAddProviderChange'
      | 'onByokAddLabelChange'
      | 'onByokAddFieldValueChange'
      | 'onByokAddSubmit'
      | 'onByokAddCancel'
    >
  > {
  /** 中文：精确删除回调，未接线时管理按钮禁用。 */
  onByokCredentialDelete?: SettingsProviderSectionProps['onByokCredentialDelete'];
  /** 中文：已按注册目录清洗的表单 Provider。 */
  safeByokAddProvider: ByokAddProviderId;
  /** 中文：父级统一控制新增开闭，编辑卡片可关闭新增草稿。 */
  isByokAddExpanded: boolean;
  /** 中文：只改变新增展示状态，不提交或选择能力。 */
  setIsByokAddExpanded: (
    value: boolean | ((previous: boolean) => boolean)
  ) => void;
}
export function ByokSettingsControls({
  text,
  byokProfiles,
  byokActiveProfileId,
  byokProfileError,
  onByokActiveProfileChange,
  onByokProfileCreate,
  onByokProfileRename,
  onByokProfileDelete,
  byokCredentialSummariesByProvider,
  onByokCredentialEdit,
  onByokCredentialDelete,
  byokAddLabel,
  byokAddFieldValues,
  byokAddStatus,
  byokAddErrorMessage,
  editingCredentialId,
  onByokAddProviderChange,
  onByokAddLabelChange,
  onByokAddFieldValueChange,
  onByokAddSubmit,
  onByokAddCancel,
  safeByokAddProvider,
  isByokAddExpanded,
  setIsByokAddExpanded,
}: ByokSettingsControlsProps) {
  const { t } = useTranslation('settings');
  // 中文：只统计安全摘要，不读取或复制凭据内容。
  const credentialCount = Object.values(
    byokCredentialSummariesByProvider
  ).reduce((count, summaries) => count + (summaries?.length ?? 0), 0);
  const [profileMode, setProfileMode] = useState<'none' | 'create' | 'rename'>(
    'none'
  );
  const [profileInput, setProfileInput] = useState('');
  const canDeleteProfile =
    byokProfiles.length > 1 && byokActiveProfileId !== 'default';
  const byokProfileErrorMessage = byokProfileError
    ? (text.profileErrorMessages[byokProfileError] ??
      text.profileErrorMessages.io_error)
    : null;
  const closeAdd = () => {
    if (byokAddStatus === 'validating') return;
    setIsByokAddExpanded(false);
    onByokAddCancel();
  };
  const form = (
    <ByokAddForm
      text={{ ...text, addByokEditCancel: text.profileCancel }}
      provider={safeByokAddProvider}
      label={byokAddLabel}
      fieldValues={byokAddFieldValues}
      status={byokAddStatus}
      errorMessage={byokAddErrorMessage}
      editingCredentialId={editingCredentialId}
      onProviderChange={onByokAddProviderChange}
      onLabelChange={onByokAddLabelChange}
      onFieldValueChange={onByokAddFieldValueChange}
      onSubmit={onByokAddSubmit}
      onCancel={closeAdd}
    />
  );
  const profileControls = (
    <>
      <div
        className="border-t border-[var(--ui-border)] pt-2"
        data-byok-profile-controls
      >
        <label className="flex items-center gap-1.5 text-[length:var(--ui-font-size-10px)] text-muted-foreground">
          <span className="select-text shrink-0">{text.profileLabel}</span>
          <select
            className={`${SETTINGS_SELECT_C_XS} min-w-0 flex-1 ${UI_SURFACE.textPrimary}`}
            value={byokActiveProfileId}
            onChange={event => {
              void onByokActiveProfileChange(event.target.value);
            }}
          >
            {byokProfiles.length === 0 ? (
              <option value="">{text.profilePlaceholder}</option>
            ) : null}
            {byokProfiles.map(profileId => (
              <option key={profileId} value={profileId}>
                {profileId}
              </option>
            ))}
          </select>
          <button
            type="button"
            title={text.profileCreate}
            data-testid="byok-profile-create"
            onClick={() => {
              setProfileMode('create');
              setProfileInput('');
            }}
            className="rounded p-1 text-[length:var(--ui-font-size-13px)] text-muted-foreground/55 transition hover:text-muted-foreground"
          >
            {text.profileCreate}
          </button>
          <button
            type="button"
            title={text.profileRename}
            data-testid="byok-profile-rename"
            onClick={() => {
              setProfileMode('rename');
              setProfileInput(byokActiveProfileId);
            }}
            className="rounded p-1 text-[length:var(--ui-font-size-13px)] text-muted-foreground/55 transition hover:text-muted-foreground"
          >
            {text.profileRename}
          </button>
          <button
            type="button"
            title={text.profileDelete}
            data-testid="byok-profile-delete"
            onClick={() => {
              if (typeof window !== 'undefined' && window.confirm) {
                const confirmed = window.confirm(text.profileDeleteConfirm);
                if (!confirmed) {
                  return;
                }
              }
              void onByokProfileDelete(byokActiveProfileId);
            }}
            disabled={!canDeleteProfile}
            className="rounded p-1 text-[length:var(--ui-font-size-13px)] text-muted-foreground/55 transition hover:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-30"
          >
            {text.profileDelete}
          </button>
        </label>
        <p className="mt-1.5 select-text text-[length:var(--ui-font-size-10px)] text-muted-foreground/50">
          {t('page.providerSettings.available.profileHint')}
        </p>
      </div>
      {profileMode !== 'none' ? (
        <div className="flex items-center gap-2 text-[length:var(--ui-font-size-11px)] text-muted-foreground">
          <span className="select-text shrink-0">{text.profileNameInput}</span>
          <input
            data-testid="byok-profile-input"
            className={`${SETTINGS_INPUT_C_XS} min-w-0 flex-1 ${UI_SURFACE.textPrimary}`}
            value={profileInput}
            onInput={event =>
              setProfileInput((event.target as HTMLInputElement).value)
            }
            onChange={event => setProfileInput(event.target.value)}
          />
          <button
            type="button"
            data-testid="byok-profile-save"
            onClick={() => {
              if (profileMode === 'create') {
                void onByokProfileCreate(profileInput);
              } else {
                void onByokProfileRename(byokActiveProfileId, profileInput);
              }
              setProfileMode('none');
            }}
            className={`h-8 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2 py-1 text-xs ${UI_SURFACE.textPrimary} transition hover:bg-[var(--ui-neutral-hover)]`}
          >
            {text.profileSave}
          </button>
          <button
            type="button"
            onClick={() => {
              setProfileMode('none');
              setProfileInput('');
            }}
            className={`h-8 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2 py-1 text-xs ${UI_SURFACE.textPrimary} transition hover:bg-[var(--ui-neutral-hover)]`}
          >
            {text.profileCancel}
          </button>
        </div>
      ) : null}
    </>
  );
  return (
    <div
      className="settings-credential-controls"
      data-testid="settings-credential-actions"
    >
      <div className="settings-credential-summary">
        <strong>
          {t('page.providerSettings.available.credentialSummary')}
        </strong>
        <span>
          {byokProfileErrorMessage
            ? t('page.providerSettings.available.credentialCountUnavailable')
            : t('page.providerSettings.available.credentialCount', {
                count: credentialCount,
              })}
        </span>
      </div>
      {byokProfileErrorMessage ? (
        <p
          role="alert"
          data-testid="byok-profile-error"
          className="select-text text-xs text-destructive"
        >
          {byokProfileErrorMessage}
        </p>
      ) : null}
      <div className="settings-credential-buttons">
        <ByokCredentialManager
          profileId={byokActiveProfileId}
          summaries={byokCredentialSummariesByProvider}
          onEdit={onByokCredentialEdit}
          onDelete={onByokCredentialDelete}
          loadErrorMessage={byokProfileErrorMessage}
          controls={profileControls}
        />
        <div className="settings-byok-actions">
          <button
            type="button"
            data-testid="byok-add-toggle"
            onClick={() => {
              setIsByokAddExpanded(true);
            }}
            className="settings-add-credential"
          >
            <Plus size={15} strokeWidth={1.8} aria-hidden="true" />
            <span>{t('page.providerSettings.available.addCredential')}</span>
          </button>
          <Modal
            isOpen={isByokAddExpanded}
            title={text.addByokHeading}
            ariaLabel={text.addByokHeading}
            closeLabel={text.profileCancel}
            onClose={closeAdd}
            disableEscapeClose={byokAddStatus === 'validating'}
            testId="byok-add-dialog"
            size="compact"
          >
            {isByokAddExpanded ? form : null}
          </Modal>
        </div>
      </div>
    </div>
  );
}
