import { Plus } from 'lucide-react';
// 中文：整页设置原型的凭据入口，复用正式凭据管理器和新增表单。
import { useState } from 'react';
import { Modal } from 'renderer/shared/ui/Modal/Modal';
import { ByokAddForm } from '../sections/provider/ui/ByokAddForm';
import { ByokCredentialManager } from '../sections/provider/ui/ByokCredentialManager';
import type { SettingsProviderSectionProps } from '../types/SettingsProviderSection.types';

type ByokCredentialSummaries = NonNullable<
  SettingsProviderSectionProps['byokCredentialSummariesByProvider']
>;
type ByokAddProvider = NonNullable<
  SettingsProviderSectionProps['byokAddProvider']
>;
type ByokAddFieldValues = NonNullable<
  SettingsProviderSectionProps['byokAddFieldValues']
>;
type ByokAddStatus = NonNullable<SettingsProviderSectionProps['byokAddStatus']>;

/** 中文：动作栏只接收已脱敏摘要和表单草稿，不触碰正式设置 Store。 */
interface SettingsWorkspaceCredentialActionsProps {
  /** 中文：当前安全档案 ID。 */
  profileId: string;
  /** 中文：当前档案中按服务商归类的脱敏凭据摘要。 */
  summaries: ByokCredentialSummaries;
  /** 中文：新增凭据弹窗和表单需要的本地化文案。 */
  text: SettingsProviderSectionProps['text'];
  /** 中文：当前新增表单选择的服务商。 */
  addProvider: ByokAddProvider;
  /** 中文：用户填写的可选凭据别名。 */
  addLabel: string;
  /** 中文：当前凭据表单草稿。 */
  addFieldValues: ByokAddFieldValues;
  /** 中文：新增凭据验证的展示状态。 */
  addStatus: ByokAddStatus;
  /** 中文：新增凭据验证失败时展示的安全提示。 */
  addErrorMessage: string | null;
  /** 中文：打开目标凭据的编辑流程。 */
  onEditCredential: NonNullable<
    SettingsProviderSectionProps['onByokCredentialEdit']
  >;
  /** 中文：删除明确指定的凭据，不回退到当前选中凭据。 */
  onDeleteCredential: NonNullable<
    SettingsProviderSectionProps['onByokCredentialDelete']
  >;
  /** 中文：更新新增表单选择的服务商。 */
  onAddProviderChange: NonNullable<
    SettingsProviderSectionProps['onByokAddProviderChange']
  >;
  /** 中文：更新用户填写的凭据别名。 */
  onAddLabelChange: NonNullable<
    SettingsProviderSectionProps['onByokAddLabelChange']
  >;
  /** 中文：更新指定凭据字段的本地草稿。 */
  onAddFieldValueChange: NonNullable<
    SettingsProviderSectionProps['onByokAddFieldValueChange']
  >;
  /** 中文：提交新增凭据的演示验证。 */
  onAddSubmit: NonNullable<SettingsProviderSectionProps['onByokAddSubmit']>;
  /** 中文：关闭新增凭据弹窗并清除未提交草稿。 */
  onAddCancel: NonNullable<SettingsProviderSectionProps['onByokAddCancel']>;
}

export function SettingsWorkspaceCredentialActions({
  profileId,
  summaries,
  text,
  addProvider,
  addLabel,
  addFieldValues,
  addStatus,
  addErrorMessage,
  onEditCredential,
  onDeleteCredential,
  onAddProviderChange,
  onAddLabelChange,
  onAddFieldValueChange,
  onAddSubmit,
  onAddCancel,
}: SettingsWorkspaceCredentialActionsProps) {
  const [addOpen, setAddOpen] = useState(false);
  const savedCount = Object.values(summaries).reduce(
    (count, credentials) => count + (credentials?.length ?? 0),
    0
  );
  const closeAdd = () => {
    setAddOpen(false);
    onAddCancel();
  };

  return (
    <>
      <div className="sw-ai-toolbar" data-testid="ai-credential-actions">
        <div className="sw-ai-credential-summary">
          <strong>服务凭据</strong>
          <span>已保存 {savedCount} 份</span>
        </div>
        <div className="sw-ai-toolbar-actions">
          <div data-testid="ai-credential-manager">
            <ByokCredentialManager
              profileId={profileId}
              summaries={summaries}
              onEdit={onEditCredential}
              onDelete={onDeleteCredential}
            />
          </div>
          <button
            type="button"
            className="sw-ai-add-button"
            data-testid="ai-add-credential"
            onClick={() => setAddOpen(true)}
          >
            <Plus size={15} strokeWidth={1.8} aria-hidden="true" />
            <span>添加凭据</span>
          </button>
        </div>
      </div>
      <Modal
        isOpen={addOpen}
        title={text.addByokHeading}
        ariaLabel={text.addByokHeading}
        closeLabel={text.profileCancel}
        onClose={closeAdd}
        disableEscapeClose={addStatus === 'validating'}
        testId="byok-add-dialog"
        size="compact"
      >
        {addOpen ? (
          <ByokAddForm
            text={{ ...text, addByokEditCancel: text.profileCancel }}
            provider={addProvider}
            label={addLabel}
            fieldValues={addFieldValues}
            status={addStatus}
            errorMessage={addErrorMessage}
            editingCredentialId={null}
            onProviderChange={onAddProviderChange}
            onLabelChange={onAddLabelChange}
            onFieldValueChange={onAddFieldValueChange}
            onSubmit={onAddSubmit}
            onCancel={closeAdd}
          />
        ) : null}
      </Modal>
    </>
  );
}
