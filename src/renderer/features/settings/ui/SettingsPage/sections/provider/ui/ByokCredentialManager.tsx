// 中文：只展示非敏感凭据摘要；编辑、删除全部交给现有设置动作。
import { type ReactNode, useState } from 'react';
import {
  getByokAddProviderValidateConfig,
  listByokAddProviderIds,
  resolveByokAddProviderDisplayName,
} from 'renderer/features/settings/model/settingsProviderUiRegistry';
import type { ByokCredentialEditTarget } from 'renderer/features/settings/model/settingsProviderUiRegistry';
import { Modal } from 'renderer/shared/ui/Modal/Modal';
import type {
  ByokSecretCredentialReference,
  ByokSecretCredentialSummary,
} from 'shared/secrets/types';
import { SETTINGS_PAGE_TEXT } from '../../../text/settingsPageText';
import './ByokCredentialManager.css';

/** 中文：凭据管理只消费摘要及精确目标动作，不访问安全存储。 */
interface ByokCredentialManagerProps {
  /** 中文：当前安全档案。 */
  profileId: string;
  /** 中文：该档案的 Provider 凭据摘要。 */
  summaries: Readonly<
    Partial<Record<string, readonly ByokSecretCredentialSummary[]>>
  >;
  /** 中文：精确凭据编辑动作，与能力卡片共用。 */
  onEdit: (target: ByokCredentialEditTarget) => Promise<boolean>;
  /** 中文：精确删除动作；没有接线时禁用，不回退为删除当前选中项。 */
  onDelete?: (target: ByokSecretCredentialReference) => Promise<void>;
  /** 中文：凭据列表不可读取时说明原因，避免将未知状态显示成空列表。 */
  loadErrorMessage?: string | null;
  /** 中文：同一设置动作驱动的档案管理控件，紧凑展示时集中在管理弹窗。 */
  controls?: ReactNode;
}

export function ByokCredentialManager({
  profileId,
  summaries,
  onEdit,
  onDelete,
  loadErrorMessage = null,
  controls,
}: ByokCredentialManagerProps) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const text = SETTINGS_PAGE_TEXT.workspace.credentialManager;
  const providers = listByokAddProviderIds().filter(
    id => summaries[id]?.length
  );
  return (
    <>
      <button
        type="button"
        className="settings-credential-manager-toggle"
        onClick={() => {
          setFailed(false);
          setOpen(true);
        }}
      >
        {text.title}
      </button>
      <Modal
        isOpen={open}
        title={text.title}
        ariaLabel={text.title}
        closeLabel={text.close}
        onClose={() => setOpen(false)}
        size="compact"
        appearance="native-utility"
        mountScope="window"
        testId="byok-credential-manager-dialog"
      >
        {controls}
        <p className="mb-4 select-text text-xs text-muted-foreground">
          {text.hint}
        </p>
        {loadErrorMessage ? (
          <p role="alert" className="py-4 text-sm text-destructive">
            {loadErrorMessage}
          </p>
        ) : null}
        {providers.length === 0 && !loadErrorMessage ? (
          <p className="py-4 text-sm text-muted-foreground">{text.empty}</p>
        ) : null}
        <div className="space-y-4">
          {providers.map(providerId => (
            <section key={providerId}>
              <h3 className="mb-2 text-xs font-medium text-foreground">
                {resolveByokAddProviderDisplayName(providerId)}
              </h3>
              {summaries[providerId]?.map(credential => (
                <div
                  key={credential.credentialId}
                  className="flex items-center gap-3 border-t border-[var(--ui-border)] py-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate select-text text-sm text-foreground">
                      {credential.label || credential.credentialId}
                    </div>
                    <div className="mt-1 truncate select-text font-mono text-[length:var(--ui-font-size-11px)] text-muted-foreground">
                      {credential.displayMask}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="settings-credential-action"
                    disabled={pending}
                    onClick={() => {
                      setOpen(false);
                      void onEdit({
                        providerId,
                        credentialId: credential.credentialId,
                        secretsProfileId: profileId,
                        domain:
                          getByokAddProviderValidateConfig(providerId).type ===
                          'stt'
                            ? 'stt'
                            : 'ai',
                        displayName: credential.label,
                      });
                    }}
                  >
                    {text.edit}
                  </button>
                  <button
                    type="button"
                    className="settings-credential-action"
                    disabled={pending || !onDelete}
                    onClick={async () => {
                      if (!onDelete || !window.confirm(text.removeConfirm))
                        return;
                      setPending(true);
                      setFailed(false);
                      try {
                        await onDelete({
                          providerId,
                          credentialId: credential.credentialId,
                          secretsProfileId: profileId,
                        });
                      } catch {
                        setFailed(true);
                      } finally {
                        setPending(false);
                      }
                    }}
                  >
                    {text.remove}
                  </button>
                </div>
              ))}
            </section>
          ))}
        </div>
        {failed ? (
          <p role="alert" className="mt-3 text-xs text-destructive">
            {text.removeFailed}
          </p>
        ) : null}
      </Modal>
    </>
  );
}
