// BYOK key and profile tests for SettingsProviderSection.
// @vitest-environment jsdom
import { act } from 'react';
import { openCapabilityMenu } from './capabilityCardMenu.fixture';
import { waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { listByokAddProviderIds } from 'renderer/features/settings/model/settingsProviderUiRegistry';

import { SETTINGS_PAGE_TEXT } from '../text/settingsPageText';
import {
  renderSection,
  afterEachCleanup,
} from './SettingsProviderSection.fixtures';

afterEachCleanup();
afterEach(() => {
  Reflect.deleteProperty(window, 'App');
});

describe('SettingsProviderSection - BYOK Key Management', () => {
  it('说明安全凭据不可读取，而不是显示零份凭据或空列表', async () => {
    const { container } = renderSection({
      byokProfileError: 'credential_storage_unavailable',
      byokCredentialSummariesByProvider: {
        openai: [],
        claude: [],
        aliyun: [],
        ollama: [],
      },
    });

    expect(container.textContent).toContain(
      'System credential storage is unavailable'
    );
    expect(container.textContent).toContain('Count unavailable');
    expect(container.textContent).not.toContain('0 saved');

    const managerButton = container.querySelector<HTMLButtonElement>(
      '.settings-credential-manager-toggle'
    );
    await act(async () => {
      managerButton?.click();
    });

    expect(container.textContent).toContain(
      SETTINGS_PAGE_TEXT.providerSettings.available.profileErrorMessages
        .credential_storage_unavailable
    );
    expect(container.textContent).not.toContain(
      SETTINGS_PAGE_TEXT.workspace.credentialManager.empty
    );
  });

  it('记录编辑回调未能读取凭据的安全诊断结果', async () => {
    const logger = {
      info: vi.fn(),
      warn: vi.fn(),
    };
    Object.defineProperty(window, 'App', {
      configurable: true,
      value: { logger },
    });
    const onByokCredentialEdit = vi.fn().mockResolvedValue(false);
    const { container } = renderSection({
      aiProviderOrigins: {
        openai: 'byok',
        claude: null,
        aliyun: null,
        ollama: null,
      },
      onByokCredentialEdit,
    });
    const editButton = container.querySelector<HTMLButtonElement>(
      '[data-provider-id="openai"] [data-testid="byok-credential-edit"]'
    );

    await act(async () => {
      editButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    await waitFor(() => {
      expect(logger.info).toHaveBeenCalledWith(
        'settings.byok_credential_edit.ui_completed',
        {
          domain: 'ai',
          providerId: 'openai',
          result: 'unavailable',
        }
      );
    });
  });

  it('编辑和新增都默认遮蔽 API Key，并允许只显示被显式点击的字段', () => {
    const { container } = renderSection({
      byokAddProvider: 'openai',
      byokAddFieldValues: {
        'openai.apiKey': 'sk-secret',
        'openai.baseUrl': 'https://api.openai.com/v1',
      },
    });
    const toggle = container.querySelector<HTMLButtonElement>(
      '[data-testid="byok-add-toggle"]'
    );
    act(() => {
      toggle?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const apiKey = container.querySelector<HTMLInputElement>(
      '[data-testid="byok-field-openai-apiKey"]'
    );
    const baseUrl = container.querySelector<HTMLInputElement>(
      '[data-testid="byok-field-openai-baseUrl"]'
    );
    const reveal = container.querySelector<HTMLButtonElement>(
      '[data-testid="byok-secret-toggle-apiKey"]'
    );
    expect(apiKey?.type).toBe('password');
    expect(baseUrl?.type).toBe('text');
    expect(reveal).toBeTruthy();

    act(() => {
      reveal?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(apiKey?.type).toBe('text');
    expect(baseUrl?.type).toBe('text');
  });

  it('LLM BYOK 卡片打开共用凭据编辑弹窗并传入选中的凭据 ID', async () => {
    const onByokCredentialEdit = vi.fn().mockResolvedValue(true);
    const { container } = renderSection({
      aiProviderOrigins: {
        openai: 'byok',
        claude: null,
        aliyun: null,
        ollama: null,
      },
      onByokCredentialEdit,
    });
    const card = container.querySelector('[data-provider-id="openai"]');
    openCapabilityMenu(card);
    const editButton = card?.querySelector<HTMLButtonElement>(
      '[data-testid="byok-credential-edit"]'
    );

    expect(editButton).toBeTruthy();
    await act(async () => {
      editButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(document.body.querySelector('[data-testid="byok-credential-dialog"]'))
      .not.toBeNull();
    expect(onByokCredentialEdit).toHaveBeenCalledWith({
      domain: 'ai',
      providerId: 'openai',
      secretsProfileId: 'default',
      credentialId: 'default',
      displayName: undefined,
    });
  });

  it('安全读取凭据时明确显示加载态，完成后展示统一表单', async () => {
    let finishLoading: ((loaded: boolean) => void) | undefined;
    const onByokCredentialEdit = vi.fn(
      () =>
        new Promise<boolean>(resolve => {
          finishLoading = resolve;
        })
    );
    const { container } = renderSection({
      aiProviderOrigins: {
        openai: 'byok',
        claude: null,
        aliyun: null,
        ollama: null,
      },
      onByokCredentialEdit,
    });
    const editButton = container.querySelector<HTMLButtonElement>(
      '[data-provider-id="openai"] [data-testid="byok-credential-edit"]'
    );

    act(() => {
      editButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(Array.from(document.body.querySelectorAll('output')).map(item => item.textContent)).toContain(
      SETTINGS_PAGE_TEXT.providerSettings.available.editCredentialLoading
    );

    await act(async () => {
      finishLoading?.(true);
    });
    expect(document.body.querySelector('[data-testid="byok-add-form"]'))
      .not.toBeNull();
  });

  it('读取未完成时关闭弹窗，迟到的读取结果不重新打开弹窗', async () => {
    let finishLoading: ((loaded: boolean) => void) | undefined;
    const onByokCredentialEdit = vi.fn(
      () =>
        new Promise<boolean>(resolve => {
          finishLoading = resolve;
        })
    );
    const onByokAddCancel = vi.fn();
    const { container } = renderSection({
      aiProviderOrigins: {
        openai: 'byok',
        claude: null,
        aliyun: null,
        ollama: null,
      },
      onByokCredentialEdit,
      onByokAddCancel,
    });
    const editButton = container.querySelector<HTMLButtonElement>(
      '[data-provider-id="openai"] [data-testid="byok-credential-edit"]'
    );

    act(() => {
      editButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(document.body.querySelector('[data-testid="byok-credential-dialog"]'))
      .toBeNull();

    await act(async () => {
      finishLoading?.(true);
    });
    expect(document.body.querySelector('[data-testid="byok-credential-dialog"]'))
      .toBeNull();
    expect(onByokAddCancel).toHaveBeenCalledOnce();
  });

  it('Embedding BYOK 卡片使用相同编辑弹窗入口且不触发 LLM 路由', async () => {
    const onByokCredentialEdit = vi.fn().mockResolvedValue(true);
    const { container } = renderSection({
      embeddingAvailableProviders: ['openai'],
      embeddingProviderOrigins: { openai: 'byok', ollama: null },
      embeddingProviderSourceCapabilities: {
        openai: { byok: true, server: false },
        ollama: { byok: false, server: false },
      },
      embeddingByokSelectedKeyIds: {
        openai: 'embedding-account',
        claude: '',
        aliyun: '',
        ollama: '',
      },
      byokCredentialSummariesByProvider: {
        openai: [
          {
            credentialId: 'embedding-account',
            displayMask: '****abcd',
            createdAt: 1,
            updatedAt: 1,
          },
        ],
        claude: [],
        aliyun: [],
        ollama: [],
      },
      embeddingModelOptions: { openai: ['text-embedding-3-small'] },
      embeddingSelectedModels: { openai: 'text-embedding-3-small' },
      onByokCredentialEdit,
    });
    const card = container.querySelector(
      '[data-embedding-provider-id="openai"]'
    );
    openCapabilityMenu(card);
    const editButton = card?.querySelector<HTMLButtonElement>(
      '[data-testid="byok-credential-edit"]'
    );

    expect(editButton).toBeTruthy();
    await act(async () => {
      editButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(onByokCredentialEdit).toHaveBeenCalledWith({
      domain: 'embedding',
      providerId: 'openai',
      secretsProfileId: 'default',
      credentialId: 'embedding-account',
      displayName: undefined,
    });
  });

  it('当前使用 Server 时仍可编辑已保存的 BYOK 凭据且不切换来源', async () => {
    const onByokCredentialEdit = vi.fn().mockResolvedValue(true);
    const onAiProviderSourceChange = vi.fn();
    const { container } = renderSection({
      aiProviderOrigins: {
        openai: 'server',
        claude: null,
        aliyun: null,
        ollama: null,
      },
      aiProviderSourceCapabilities: {
        openai: { byok: true, server: true },
        claude: { byok: false, server: false },
        aliyun: { byok: false, server: false },
        ollama: { byok: false, server: false },
      },
      onByokCredentialEdit,
      onAiProviderSourceChange,
    });
    const card = container.querySelector('[data-provider-id="openai"]');
    openCapabilityMenu(card);
    const editButton = card?.querySelector<HTMLButtonElement>(
      '[data-testid="byok-credential-edit"]'
    );

    expect(editButton).toBeTruthy();
    await act(async () => {
      editButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onByokCredentialEdit).toHaveBeenCalledWith({
      domain: 'ai',
      providerId: 'openai',
      secretsProfileId: 'default',
      credentialId: 'default',
      displayName: undefined,
    });
    expect(onAiProviderSourceChange).not.toHaveBeenCalled();
  });

  it('shows byok key row only for byok source and keeps it between model and last verified', () => {
    const { container } = renderSection({
      aiProviderOrigins: {
        openai: 'byok',
        claude: null,
        aliyun: null,
        ollama: null,
      },
    });
    const card = container.querySelector('[data-provider-id="openai"]');
    if (!card) {
      throw new Error('Provider card not found');
    }
    const textContent = card.textContent ?? '';
    const modelIndex = textContent.indexOf(
      SETTINGS_PAGE_TEXT.providerSettings.available.modelLabel
    );
    const keyIndex = textContent.indexOf(
      SETTINGS_PAGE_TEXT.providerSettings.available.byokKeyLabel
    );
    const verifiedIndex = textContent.indexOf(
      SETTINGS_PAGE_TEXT.providerSettings.available.lastValidated
    );
    expect(keyIndex).toBeGreaterThan(-1);
    expect(modelIndex).toBeLessThan(keyIndex);
    expect(verifiedIndex).toBe(-1); // 中文：没有验证时间时省略占位，不伪造验证记录。

    const { container: serverContainer } = renderSection({
      aiProviderOrigins: {
        openai: 'server',
        claude: null,
        aliyun: null,
        ollama: null,
      },
    });
    const serverCard = serverContainer.querySelector(
      '[data-provider-id="openai"]'
    );
    if (!serverCard) {
      throw new Error('Provider card not found');
    }
    expect(serverCard.textContent).not.toContain(
      SETTINGS_PAGE_TEXT.providerSettings.available.byokKeyLabel
    );
  });

  it('invokes byok key callbacks for select copy delete actions', async () => {
    const {
      container,
      onAiByokKeySelect,
      onAiByokKeyCopy,
      onAiByokKeyDelete,
    } = renderSection({
      aiProviderOrigins: {
        openai: 'byok',
        claude: null,
        aliyun: null,
        ollama: null,
      },
    });
    const card = container.querySelector('[data-provider-id="openai"]');
    if (!card) {
      throw new Error('Provider card not found');
    }
    const picker = card.querySelector('[data-field-id="credential"]')!;
    act(() => picker.querySelector<HTMLButtonElement>('button[aria-haspopup]')!.click());
    await act(async () => {
      picker.querySelector<HTMLButtonElement>('[data-device-option="default"]')!.click();
    });
    expect(onAiByokKeySelect).toHaveBeenCalledWith('openai', 'default');

    openCapabilityMenu(card);
    const copyButton = card.querySelector(
      `button[aria-label="${SETTINGS_PAGE_TEXT.providerSettings.available.byokKeyCopy}"]`
    );
    const deleteButton = card.querySelector(
      `button[aria-label="${SETTINGS_PAGE_TEXT.providerSettings.available.byokKeyDelete}"]`
    );
    if (!copyButton || !deleteButton) {
      throw new Error('BYOK key action button not found');
    }
    await act(async () => {
      copyButton.dispatchEvent(new Event('click', { bubbles: true }));
      deleteButton.dispatchEvent(new Event('click', { bubbles: true }));
    });
    expect(onAiByokKeyCopy).toHaveBeenCalledWith('openai');
    expect(onAiByokKeyDelete).toHaveBeenCalledWith('openai');
  });

  it('删除 BYOK 凭据失败时在对应能力卡片显示可访问的错误提示', async () => {
    const onAiByokKeyDelete = vi
      .fn()
      .mockRejectedValue(new Error('storage unavailable'));
    const { container } = renderSection({
      aiProviderOrigins: {
        openai: 'byok',
        claude: null,
        aliyun: null,
        ollama: null,
      },
      onAiByokKeyDelete,
    });
    openCapabilityMenu(container.querySelector('[data-provider-id="openai"]'));
    const deleteButton = container.querySelector<HTMLButtonElement>(
      '[data-provider-id="openai"] button[aria-label="' +
        SETTINGS_PAGE_TEXT.providerSettings.available.byokKeyDelete +
        '"]'
    );

    expect(deleteButton).toBeTruthy();
    await act(async () => {
      deleteButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    await waitFor(() => {
      expect(container.querySelector('[role="alert"]')?.textContent).toBe(
        SETTINGS_PAGE_TEXT.providerSettings.available.removeFailed
      );
    });
    expect(onAiByokKeyDelete).toHaveBeenCalledWith('openai');
  });

  it('移除 Provider 凭据失败时保留卡片并显示可访问的错误提示', async () => {
    const onAvailableProviderRemove = vi
      .fn()
      .mockRejectedValue(new Error('secure store unavailable'));
    const { container } = renderSection({
      aiProviderOrigins: {
        openai: 'byok',
        claude: null,
        aliyun: null,
        ollama: null,
      },
      aiProviderSourceCapabilities: {
        openai: { byok: true, server: false },
        claude: { byok: false, server: false },
        aliyun: { byok: false, server: false },
        ollama: { byok: false, server: false },
      },
      onAvailableProviderRemove,
    });
    const card = container.querySelector('[data-provider-id="openai"]');
    openCapabilityMenu(card);
    const removeButton = Array.from(card?.querySelectorAll('button') ?? []).find(
      button =>
        button.textContent?.trim() ===
        SETTINGS_PAGE_TEXT.providerSettings.available.remove
    );

    expect(removeButton).toBeTruthy();
    await act(async () => {
      removeButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    await waitFor(() => {
      expect(card?.querySelector('[role="alert"]')?.textContent).toBe(
        SETTINGS_PAGE_TEXT.providerSettings.available.removeFailed
      );
    });
    expect(container.querySelector('[data-provider-id="openai"]')).toBeTruthy();
    expect(onAvailableProviderRemove).toHaveBeenCalledWith('openai');
  });

  it('keeps embedding byok key callbacks independent from text models', async () => {
    const {
      container,
      onAiByokKeySelect,
      onEmbeddingByokKeySelect,
      onAiByokKeyCopy,
      onEmbeddingByokKeyCopy,
      onAiByokKeyDelete,
      onEmbeddingByokKeyDelete,
    } = renderSection({
      embeddingAvailableProviders: ['openai'],
      embeddingProviderOrigins: {
        openai: 'byok',
        ollama: null,
      },
      embeddingProviderSourceCapabilities: {
        openai: { byok: true, server: false },
        ollama: { byok: false, server: false },
      },
      byokCredentialSummariesByProvider: {
        openai: [
          {
            credentialId: 'default',
            displayMask: '****test',
            createdAt: Date.now(),
            updatedAt: Date.now(),
          },
        ],
        claude: [],
        aliyun: [],
        ollama: [],
      },
      aiByokSelectedKeyIds: {
        openai: '',
        claude: '',
        aliyun: '',
        ollama: '',
      },
      embeddingByokSelectedKeyIds: {
        openai: 'default',
        claude: '',
        aliyun: '',
        ollama: '',
      },
      embeddingModelOptions: { openai: ['text-embedding-3-small'] },
      embeddingSelectedModels: { openai: '' },
      embeddingProviderLastValidatedAt: { openai: Date.now() },
      embeddingProviderErrors: { openai: null },
    });
    const card = container.querySelector('[data-embedding-provider-id="openai"]');
    if (!card) {
      throw new Error('Embedding provider card not found');
    }
    const picker = card.querySelector('[data-field-id="credential"]')!;
    act(() => picker.querySelector<HTMLButtonElement>('button[aria-haspopup]')!.click());
    await act(async () => {
      picker.querySelector<HTMLButtonElement>('[data-device-option="default"]')!.click();
    });
    openCapabilityMenu(card);
    const copyButton = card.querySelector(
      `button[aria-label="${SETTINGS_PAGE_TEXT.providerSettings.available.byokKeyCopy}"]`
    );
    const deleteButton = card.querySelector(
      `button[aria-label="${SETTINGS_PAGE_TEXT.providerSettings.available.byokKeyDelete}"]`
    );
    if (!copyButton || !deleteButton) {
      throw new Error('Embedding BYOK action button not found');
    }
    await act(async () => {
      copyButton.dispatchEvent(new Event('click', { bubbles: true }));
      deleteButton.dispatchEvent(new Event('click', { bubbles: true }));
    });

    expect(onEmbeddingByokKeySelect).toHaveBeenCalledWith('openai', 'default');
    expect(onEmbeddingByokKeyCopy).toHaveBeenCalledWith('openai');
    expect(onEmbeddingByokKeyDelete).toHaveBeenCalledWith('openai');
    expect(onAiByokKeySelect).not.toHaveBeenCalled();
    expect(onAiByokKeyCopy).not.toHaveBeenCalled();
    expect(onAiByokKeyDelete).not.toHaveBeenCalled();
  });
});

describe('SettingsProviderSection - BYOK Profile Management', () => {
  it('switches byok profile from provider section header', async () => {
    const { container, onByokActiveProfileChange } = renderSection();
    act(() => container.querySelector<HTMLButtonElement>('.settings-credential-manager-toggle')?.click());
    const profileSelect = document.querySelector(
      '[data-byok-profile-controls] select'
    ) as HTMLSelectElement | null;
    if (!profileSelect) {
      throw new Error('BYOK profile select not found');
    }
    await act(async () => {
      profileSelect.value = 'work';
      profileSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(onByokActiveProfileChange).toHaveBeenCalledWith('work');
  });

  it('supports byok profile create and rename actions', async () => {
    const { container, onByokProfileCreate, onByokProfileRename } =
      renderSection({
        byokActiveProfileId: 'work',
      });
    act(() => container.querySelector<HTMLButtonElement>('.settings-credential-manager-toggle')?.click());
    const addButton = document.querySelector(
      'button[data-testid="byok-profile-create"]'
    );
    const renameButton = document.querySelector(
      'button[data-testid="byok-profile-rename"]'
    );
    if (!addButton || !renameButton) {
      throw new Error('Profile action buttons not found');
    }
    await act(async () => {
      addButton.dispatchEvent(new Event('click', { bubbles: true }));
    });
    const createInput = document.querySelector(
      'input[data-testid="byok-profile-input"]'
    );
    const saveButton = document.querySelector(
      'button[data-testid="byok-profile-save"]'
    );
    if (!createInput || !saveButton) {
      throw new Error('Profile create input not found');
    }
    await act(async () => {
      (createInput as HTMLInputElement).value = 'team';
      createInput.dispatchEvent(new Event('input', { bubbles: true }));
      createInput.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await act(async () => {
      saveButton.dispatchEvent(new Event('click', { bubbles: true }));
    });
    expect(onByokProfileCreate).toHaveBeenCalledWith('team');

    await act(async () => {
      renameButton.dispatchEvent(new Event('click', { bubbles: true }));
    });
    const renameInput = document.querySelector(
      'input[data-testid="byok-profile-input"]'
    );
    const renameSaveButton = document.querySelector(
      'button[data-testid="byok-profile-save"]'
    );
    if (!renameInput || !renameSaveButton) {
      throw new Error('Profile rename input not found');
    }
    await act(async () => {
      (renameInput as HTMLInputElement).value = 'team-renamed';
      renameInput.dispatchEvent(new Event('input', { bubbles: true }));
      renameInput.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await act(async () => {
      renameSaveButton.dispatchEvent(new Event('click', { bubbles: true }));
    });
    expect(onByokProfileRename).toHaveBeenCalledWith('work', 'team-renamed');
  });

  it('allows renaming default byok profile', async () => {
    const { container, onByokProfileRename } = renderSection({
      byokActiveProfileId: 'default',
    });
    act(() => container.querySelector<HTMLButtonElement>('.settings-credential-manager-toggle')?.click());
    const renameButton = document.querySelector(
      'button[data-testid="byok-profile-rename"]'
    ) as HTMLButtonElement | null;
    if (!renameButton) {
      throw new Error('Profile rename button not found');
    }
    expect(renameButton.disabled).toBe(false);

    await act(async () => {
      renameButton.dispatchEvent(new Event('click', { bubbles: true }));
    });
    const renameInput = document.querySelector(
      'input[data-testid="byok-profile-input"]'
    ) as HTMLInputElement | null;
    const saveButton = document.querySelector(
      'button[data-testid="byok-profile-save"]'
    );
    if (!renameInput || !saveButton) {
      throw new Error('Profile rename controls not found');
    }
    await act(async () => {
      renameInput.value = 'primary';
      renameInput.dispatchEvent(new Event('input', { bubbles: true }));
      renameInput.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await act(async () => {
      saveButton.dispatchEvent(new Event('click', { bubbles: true }));
    });
    expect(onByokProfileRename).toHaveBeenCalledWith('default', 'primary');
  });

  it('supports byok profile delete action with confirm', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { container, onByokProfileDelete } = renderSection({
      byokProfiles: ['default', 'work'],
      byokActiveProfileId: 'work',
    });
    act(() => container.querySelector<HTMLButtonElement>('.settings-credential-manager-toggle')?.click());
    const deleteButton = document.querySelector(
      'button[data-testid="byok-profile-delete"]'
    );
    if (!deleteButton) {
      throw new Error('Profile delete button not found');
    }
    await act(async () => {
      deleteButton.dispatchEvent(new Event('click', { bubbles: true }));
    });
    expect(confirmSpy).toHaveBeenCalled();
    expect(onByokProfileDelete).toHaveBeenCalledWith('work');
  });
});

describe('SettingsProviderSection - Add BYOK Provider', () => {
  it('supports add byok provider actions in available section', async () => {
    const {
      container,
      onByokAddProviderChange,
      onByokAddSubmit,
    } = renderSection();
    const expandButton = container.querySelector(
      'button[data-testid="byok-add-toggle"]'
    );
    if (!expandButton) {
      throw new Error('BYOK expand button not found');
    }
    await act(async () => {
      expandButton.dispatchEvent(new Event('click', { bubbles: true }));
    });
    const selects = container.querySelectorAll('select');
    const byokProviderSelect = selects[0] as HTMLSelectElement | undefined;
    const addByokAliasLabel = Array.from(container.querySelectorAll('label')).find(
      label =>
        label.textContent?.includes(
          SETTINGS_PAGE_TEXT.providerSettings.available.addByokLabelInput
        )
    );
    const labelInput = addByokAliasLabel?.querySelector(
      'input'
    ) as HTMLInputElement | null;
    const submitButton = Array.from(container.querySelectorAll('button')).find(
      button =>
        button.textContent?.trim() ===
        SETTINGS_PAGE_TEXT.providerSettings.available.addByokSubmit
    );
    if (!byokProviderSelect || !labelInput || !submitButton) {
      throw new Error('BYOK add controls not found');
    }
    await act(async () => {
      byokProviderSelect.value = 'tencent-asr';
      byokProviderSelect.dispatchEvent(new Event('change', { bubbles: true }));
      labelInput.value = 'Work';
      labelInput.dispatchEvent(new Event('input', { bubbles: true }));
      labelInput.dispatchEvent(new Event('change', { bubbles: true }));
      submitButton.dispatchEvent(new Event('click', { bubbles: true }));
    });
    expect(onByokAddProviderChange).toHaveBeenCalledWith('tencent-asr');
    expect(onByokAddSubmit).toHaveBeenCalled();
  });

  it('keeps add byok form collapsed by default and expands on click', async () => {
    const { container } = renderSection();
    const submitBeforeExpand = Array.from(
      container.querySelectorAll('button')
    ).find(
      button =>
        button.textContent?.trim() ===
        SETTINGS_PAGE_TEXT.providerSettings.available.addByokSubmit
    );
    expect(submitBeforeExpand).toBeUndefined();

    const expandButton = container.querySelector(
      'button[data-testid="byok-add-toggle"]'
    );
    if (!expandButton) {
      throw new Error('BYOK expand button not found');
    }
    await act(async () => {
      expandButton.dispatchEvent(new Event('click', { bubbles: true }));
    });

    const submitAfterExpand = Array.from(
      container.querySelectorAll('button')
    ).find(
      button =>
        button.textContent?.trim() ===
        SETTINGS_PAGE_TEXT.providerSettings.available.addByokSubmit
    );
    expect(submitAfterExpand).toBeDefined();
  });

  it('收起 BYOK 新增表单时调用取消回调清除未提交草稿', async () => {
    const onByokAddCancel = vi.fn();
    const { container } = renderSection({ onByokAddCancel });
    const toggle = container.querySelector<HTMLButtonElement>(
      '[data-testid="byok-add-toggle"]'
    );

    await act(async () => {
      toggle?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(container.querySelector('[data-testid="byok-add-form"]')).toBeTruthy();

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="byok-add-cancel"]')?.click();
    });

    expect(onByokAddCancel).toHaveBeenCalledOnce();
    expect(container.querySelector('[data-testid="byok-add-form"]')).toBeNull();
  });

  it('falls back to registry provider names when text maps are missing', async () => {
    const fallbackText = {
      ...SETTINGS_PAGE_TEXT.providerSettings.available,
      providers: {},
      embeddingProviders: {},
      addByokProviderOptions: {},
    } as const;
    const { container } = renderSection({
      text: fallbackText,
      embeddingAvailableProviders: ['openai'],
      embeddingProviderOrigins: {
        openai: 'byok',
        ollama: null,
      },
      embeddingProviderSourceCapabilities: {
        openai: { byok: true, server: false },
        ollama: { byok: false, server: false },
      },
      embeddingModelOptions: { openai: ['text-embedding-3-small'] },
      embeddingSelectedModels: { openai: '' },
      embeddingProviderLastValidatedAt: { openai: null },
      embeddingProviderErrors: { openai: null },
    });

    expect(container.textContent).toContain('OpenAI');

    const expandButton = container.querySelector(
      'button[data-testid="byok-add-toggle"]'
    );
    if (!expandButton) {
      throw new Error('BYOK expand button not found');
    }
    await act(async () => {
      expandButton.dispatchEvent(new Event('click', { bubbles: true }));
    });
    const providerSelect = container.querySelectorAll('select')[0];
    expect(providerSelect?.textContent).toContain('Tencent ASR');
  });

  it('falls back to the first registered BYOK provider when input is invalid', async () => {
    const { container } = renderSection({
      byokAddProvider: 'invalid-provider' as never,
    });

    const expandButton = container.querySelector(
      'button[data-testid="byok-add-toggle"]'
    );
    if (!expandButton) {
      throw new Error('BYOK expand button not found');
    }

    await act(async () => {
      expandButton.dispatchEvent(new Event('click', { bubbles: true }));
    });

    const providerSelect = container.querySelectorAll('select')[0];
    if (!providerSelect) {
      throw new Error('BYOK provider select not found');
    }

    expect((providerSelect as HTMLSelectElement).value).toBe(
      listByokAddProviderIds()[0]
    );
  });
});
