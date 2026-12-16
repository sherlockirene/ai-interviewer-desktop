// @vitest-environment jsdom
// 中文：锁定完整 Provider 卡片与唯一选中模型参数区的布局边界。
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import type { ReactNode } from 'react';
import i18n from 'i18n';
import { afterEach, expect, it, vi } from 'vitest';
import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import { openCapabilityMenu } from '../../../../__test__/capabilityCardMenu.fixture';
import { AiProviderSection } from '../AiProviderSection';
import type { AiProviderSectionProps } from '../AiProviderSection';

afterEach(cleanup);

/** 中文：无密钥明文的两服务商快照，覆盖 BYOK 与 Server 卡片。 */
const createProps = (activeAiProvider: 'ollama' | 'aliyun') => ({
  text: SETTINGS_PAGE_TEXT.providerSettings.available,
  activeAiProvider,
  textAvailableProviders: ['ollama', 'aliyun'],
  aiProviderOrigins: { ollama: 'byok', aliyun: 'server' },
  aiProviderSourceCapabilities: {
    ollama: { byok: true, server: true },
    aliyun: { byok: true, server: true },
  },
  aiModelOptions: {
    ollama: ['gemma3:4b', 'gemma3:12b'],
    aliyun: ['qwen3.6-flash'],
  },
  aiSelectedModels: { ollama: 'gemma3:4b', aliyun: 'qwen3.6-flash' },
  aiTaskModelOverrides: {},
  aiTaskParameterConfig: {},
  aiDefaultMaxOutputTokens: 8192,
  aiDefaultReasoning: { mode: 'model_default' },
  aiProviderErrors: {},
  byokCredentialSummariesByProvider: {
    ollama: [
      { credentialId: 'ollama-key', label: 'Ollama key', displayMask: '••••', createdAt: 1, updatedAt: 1 },
      { credentialId: 'ollama-key-2', label: 'Backup key', displayMask: '••••', createdAt: 2, updatedAt: 2 },
    ],
  },
  aiByokSelectedKeyIds: { ollama: 'ollama-key' },
  byokActiveProfileId: 'profile-a',
  providerLastValidatedAt: { ollama: 10, aliyun: 20 },
  onAiProviderChange: vi.fn(),
  onAiProviderSourceChange: vi.fn(),
  onAvailableProviderRemove: vi.fn(),
  onAiModelChange: vi.fn(),
  onAiTaskModelOverrideChange: vi.fn(),
  onAiTaskParameterOverrideChange: vi.fn(),
  onAiByokKeySelect: vi.fn(),
  onAiByokKeyCopy: vi.fn(),
  onAiByokKeyDelete: vi.fn(),
  onByokCredentialEdit: vi.fn(async () => true),
  availableCardBase: 'provider-card',
  availableCardSelected: 'provider-card-selected',
}) as unknown as AiProviderSectionProps;

it('keeps complete service cards and renders one parameter panel for the active binding', async () => {
  const props = createProps('ollama');
  const content = AiProviderSection(props);
  expect(content).toHaveProperty('cards');
  expect(content).toHaveProperty('modelSettings');

  const view = content as unknown as {
    cards: ReactNode[];
    modelSettings: ReactNode;
  };
  render(
    <>
      <section data-testid="provider-grid">{view.cards}</section>
      <section data-testid="parameter-panel">{view.modelSettings}</section>
    </>
  );

  const grid = screen.getByTestId('provider-grid');
  const panel = screen.getByTestId('parameter-panel');
  expect(grid.querySelectorAll('article.capability-card')).toHaveLength(2);
  expect(within(grid).getAllByTestId('provider-model-trigger')).toHaveLength(2);
  expect(within(grid).getAllByRole('button', { name: 'BYOK' })).toHaveLength(2);
  expect(within(grid).getByTestId('byok-credential-edit')).not.toBeNull();
  expect(within(grid).queryByLabelText(props.text.byokKeyCopy)).toBeNull();
  expect(within(grid).queryByLabelText(props.text.byokKeyDelete)).toBeNull();
  expect(within(grid).getAllByText(new RegExp(i18n.t('settings:capabilityCards.providerLastVerified')))).toHaveLength(2);
  expect(within(grid).queryByTestId('task-model-settings')).toBeNull();
  expect(within(panel).queryByTestId('task-model-settings')).toBeNull();
  fireEvent.click(within(panel).getByTestId('ai-task-model-settings-toggle'));
  expect(within(panel).getByTestId('task-model-settings')).not.toBeNull();
  expect(
    within(panel)
      .getByTestId('ai-task-model-settings-panel')
      .getAttribute('data-model-id')
  ).toBe('gemma3:4b');

  const ollamaCard = grid.querySelector<HTMLElement>(
    '[data-provider-id="ollama"]'
  );
  if (!ollamaCard) {
    throw new Error('Ollama provider card was not rendered');
  }
  const credentialSelect = ollamaCard.querySelector<HTMLButtonElement>('[data-field-id="credential"] button[aria-haspopup]');
  if (!credentialSelect) {
    throw new Error('Ollama credential selector was not rendered');
  }
  fireEvent.click(credentialSelect);
  fireEvent.click(ollamaCard.querySelector('[data-device-option="ollama-key-2"]')!);
  expect(props.onAiByokKeySelect).toHaveBeenCalledWith('ollama', 'ollama-key-2');
  fireEvent.click(within(ollamaCard).getByTestId('byok-credential-edit'));
  expect(props.onByokCredentialEdit).toHaveBeenCalledWith({
    domain: 'ai',
    providerId: 'ollama',
    secretsProfileId: 'profile-a',
    credentialId: 'ollama-key',
    displayName: 'Ollama key',
  });
  openCapabilityMenu(ollamaCard);
  fireEvent.click(within(ollamaCard).getByLabelText(props.text.byokKeyCopy));
  expect(props.onAiByokKeyCopy).toHaveBeenCalledWith('ollama');
  openCapabilityMenu(ollamaCard);
  await act(async () => {
    fireEvent.click(within(ollamaCard).getByLabelText(props.text.byokKeyDelete));
  });
  expect(props.onAiByokKeyDelete).toHaveBeenCalledWith('ollama');
  fireEvent.click(within(ollamaCard).getByRole('button', { name: 'Server' }));
  expect(props.onAiProviderSourceChange).toHaveBeenCalledWith('ollama', 'server');
  fireEvent.click(grid.querySelector('[data-provider-id="aliyun"]')!);
  expect(props.onAiProviderChange).toHaveBeenCalledWith('aliyun');
  fireEvent.click(within(grid).getAllByTestId('provider-model-trigger')[0]);
  fireEvent.click(grid.querySelector('[data-provider-model-option="gemma3:12b"]')!);
  expect(props.onAiModelChange).toHaveBeenCalledWith('ollama', 'gemma3:12b');
});

it('switches the single parameter projection with the active provider', () => {
  const content = AiProviderSection(createProps('aliyun')) as unknown as {
    modelSettings: ReactNode;
  };
  render(<section data-testid="parameter-panel">{content.modelSettings}</section>);
  expect(
    screen.getByTestId('ai-task-model-settings-panel').getAttribute('data-provider-id')
  ).toBe('aliyun');
  expect(screen.getByTestId('parameter-panel').textContent).toContain('qwen3.6-flash');
  fireEvent.click(screen.getByTestId('ai-task-model-settings-toggle'));
  expect(screen.getAllByTestId('task-model-settings')).toHaveLength(1);
});

it('collapses advanced model parameters by default and opens from the full header row', () => {
  const content = AiProviderSection(createProps('ollama')) as unknown as {
    modelSettings: ReactNode;
  };
  render(<section data-testid="parameter-panel">{content.modelSettings}</section>);

  const toggle = screen.getByTestId('ai-task-model-settings-toggle');
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  expect(screen.queryByTestId('ai-default-parameters-summary')).toBeNull();
  expect(screen.queryByTestId('task-model-settings')).toBeNull();

  fireEvent.click(toggle);

  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  expect(screen.getByTestId('ai-default-parameters-summary')).not.toBeNull();
  expect(screen.getByTestId('task-model-settings')).not.toBeNull();
});

it('keeps global defaults available but hides task overrides until a model is available', () => {
  const props = createProps('ollama');
  props.aiModelOptions = { ollama: [], aliyun: ['qwen3.6-flash'] };
  props.aiSelectedModels = { ollama: '', aliyun: 'qwen3.6-flash' };
  const content = AiProviderSection(props) as unknown as {
    modelSettings: ReactNode;
  };

  render(<>{content.modelSettings}</>);

  expect(screen.queryByTestId('ai-default-parameters-summary')).toBeNull();
  fireEvent.click(screen.getByTestId('ai-task-model-settings-toggle'));
  expect(screen.getByTestId('ai-default-parameters-summary')).not.toBeNull();
  expect(screen.queryByTestId('task-model-settings')).toBeNull();
});
