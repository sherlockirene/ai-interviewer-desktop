// @vitest-environment jsdom
// 中文：锁定 Storybook 的独立参数区域，不改动正式设置动作。
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import { TaskModelSettingsLayoutPreview } from '../__storybooks__/TaskModelSettingsLayoutPreview';
import type {
  AiProviderCardProps,
  AiTaskModelSettingsProps,
} from '../cardShared';

afterEach(cleanup);
/** 中文：预览使用虚构凭据及模型，禁止访问真实安全仓库。 */
const props: AiProviderCardProps & AiTaskModelSettingsProps = {
  providerId: 'deepseek', text: SETTINGS_PAGE_TEXT.providerSettings.available,
  isSelected: true, source: 'byok', sourceCapabilities: { byok: true, server: false },
  selectedByokSecretsProfileId: 'default', selectedByokKeyId: 'fixture',
  byokKeySummaries: [{
    credentialId: 'fixture', label: 'Story credential', displayMask: '•••• 1234',
    createdAt: 1, updatedAt: 1,
  }], lastValidatedAt: 1, errorCode: null,
  health: { status: 'valid', code: null, source: 'byok', canRevalidate: false, canDelete: true },
  selectedModel: 'deepseek-flash', modelOptions: ['deepseek-flash'],
  availableCardBase: '', availableCardSelected: '',
  onSourceChange: vi.fn(), onModelChange: vi.fn(), onSelect: vi.fn(),
  onRemove: vi.fn(), onByokKeySelect: vi.fn(), onByokKeyCopy: vi.fn(), onByokKeyDelete: vi.fn(),
  onCredentialEdit: vi.fn(async () => true),
  onTaskModelOverrideChange: vi.fn(), onTaskResourceOverrideChange: vi.fn(),
};
it('Storybook 使用完整生产 Provider 卡片，模型参数默认折叠且入口唯一', () => {
  render(<TaskModelSettingsLayoutPreview {...props} />);
  const gallery = screen.getByTestId('preview-provider-gallery');
  expect(gallery.className).toContain('items-start');
  expect(gallery.querySelector('[data-testid="task-model-settings"]')).toBeNull();
  expect(gallery.querySelectorAll('article.capability-card')).toHaveLength(2);
  expect(gallery.querySelectorAll('[data-testid="provider-model-trigger"]')).toHaveLength(2);
  expect(gallery.querySelectorAll('[data-testid="provider-card-health-indicator"]')).toHaveLength(2);
  expect(gallery.querySelectorAll('[data-testid="byok-credential-edit"]')).toHaveLength(1);
  expect(gallery.querySelector('[data-access-kind="server"] [data-field-id="credential"]')).toBeNull();
  const parameters = screen.getByTestId('preview-model-parameters');
  expect(parameters.querySelectorAll('[data-testid="ai-task-model-settings-panel"]')).toHaveLength(1);
  expect(parameters.querySelector('[data-testid="task-model-settings"]')).toBeNull();
  expect(screen.queryByTestId('ai-default-parameters-summary')).toBeNull();

  fireEvent.click(screen.getByTestId('ai-task-model-settings-toggle'));

  expect(screen.getAllByTestId('ai-default-parameters-summary')).toHaveLength(1);
  expect(parameters.querySelector('[data-testid="task-model-settings"]')).not.toBeNull();
});
