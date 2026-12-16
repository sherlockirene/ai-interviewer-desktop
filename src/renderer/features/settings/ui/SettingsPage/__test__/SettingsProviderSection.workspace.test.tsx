import { buildTtsSettingsState } from 'renderer/features/settings/model/ttsSettingsModel';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
// @vitest-environment jsdom
// 中文：能力域导航只改变展示，不修改冻结选择；凭据操作保持现有入口。
import { act } from 'react';
import { fireEvent, getByRole, within } from '@testing-library/dom';
import { describe, expect, it, vi } from 'vitest';
import { renderSection, afterEachCleanup } from './SettingsProviderSection.fixtures';

afterEachCleanup();

describe('AI services workspace', () => {
  it('opens the TTS tab from a notification target and only emits explicit settings actions', () => {
    const view = buildTtsSettingsState({ settings: DEFAULT_SETTINGS, drafts: {}, summaries: {},
      runtimeServiceKeys: ['local-kokoro:kokoro-v1_1'], localStatusByService: { 'local-kokoro:kokoro-v1_1': { ready: true, resourceVersion: 'v1.1-zh-fp32' } }, localLoading: false, loadingKeys: new Set() });
    const onSelect = vi.fn();
    const { container } = renderSection({ settingsNavigationTarget: { section: 'provider', domain: 'tts' },
      ttsSettings: { cards: view.cards, onSelect, onSourceChange: vi.fn(), onCredentialChange: vi.fn(),
        onModelChange: vi.fn(), onVoiceChange: vi.fn(), onRefresh: vi.fn() } });
    expect(getByRole(container, 'tab', { name: 'Text-to-Speech' }).getAttribute('aria-selected')).toBe('true');
    const panel = container.querySelector('[data-testid="settings-tts-section"]');
    expect(panel?.textContent).toContain('Kokoro');
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('groups credential actions before compact icon navigation without changing selection', () => {
    const { container, onAiProviderSourceChange } = renderSection();
    const toolbar = container.querySelector('[data-testid="settings-credential-actions"]');
    expect(toolbar).not.toBeNull();
    expect(toolbar?.textContent).toContain('Service credentials');
    expect(toolbar?.textContent).toMatch(/\d+ saved/);
    expect(within(toolbar as HTMLElement).getByRole('button', { name: 'Credential Manager' })).toBeTruthy();
    expect(toolbar?.querySelector('[data-testid="byok-add-toggle"]')).not.toBeNull();
    const tabs = getByRole(container, 'tablist');
    expect((toolbar as HTMLElement).compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    for (const tab of within(tabs).getAllByRole('tab')) {
      expect(tab.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    }
    expect(container.querySelector('[data-provider-id="openai"]')?.getAttribute('data-selected')).toBe('true');
    expect(onAiProviderSourceChange).not.toHaveBeenCalled();
  });
  it('directs an empty catalog to Add BYOK rather than an obsolete position', () => {
    const { container } = renderSection({ textAvailableProviders: [] });
    const empty = container.querySelector('[data-testid="settings-llm-section"]');
    expect(empty?.textContent).toContain('Add BYOK');
    expect(empty?.textContent).not.toContain('below');
  });
  it('manages the exact credential without first changing the active key or source', async () => {
    const edit = vi.fn().mockResolvedValue(false);
    const remove = vi.fn().mockResolvedValue(undefined);
    const confirmation = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { container, onAiByokKeySelect, onAiProviderSourceChange } = renderSection({
      onByokCredentialEdit: edit, onByokCredentialDelete: remove,
      byokCredentialSummariesByProvider: { openai: [{ credentialId: 'key-b', label: 'Alternate', displayMask: '****abcd', createdAt: 1, updatedAt: 1 }] },
    });
    act(() => fireEvent.click(getByRole(container, 'button', { name: 'Credential Manager' })));
    const manager = getByRole(document.body, 'dialog', { name: 'Credential Manager' });
    await act(async () => fireEvent.click(within(manager).getByRole('button', { name: 'Remove' })));
    expect(remove).toHaveBeenCalledWith({ providerId: 'openai', secretsProfileId: 'default', credentialId: 'key-b' });
    expect(onAiByokKeySelect).not.toHaveBeenCalled();
    expect(onAiProviderSourceChange).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(within(manager).getByRole('button', { name: 'Edit' })));
    expect(edit).toHaveBeenCalledWith(expect.objectContaining({ domain: 'ai', providerId: 'openai', secretsProfileId: 'default', credentialId: 'key-b' }));
    confirmation.mockRestore();
  });

  it('retains the manager and displays failure when secure credential removal fails', async () => {
    const confirmation = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { container } = renderSection({ onByokCredentialDelete: vi.fn().mockRejectedValue(new Error('storage failure')) });
    act(() => fireEvent.click(getByRole(container, 'button', { name: 'Credential Manager' })));
    const manager = getByRole(document.body, 'dialog', { name: 'Credential Manager' });
    await act(async () => fireEvent.click(within(manager).getByRole('button', { name: 'Remove' })));
    expect(within(manager).getByRole('alert').textContent).toContain('Unable to remove');
    confirmation.mockRestore();
  });
  it.each(['ai', 'stt', 'embedding', 'ocr'] as const)('reveals the %s domain requested by a notification', domain => {
    const { container } = renderSection({ settingsNavigationTarget: { section: 'provider', domain } });
    const panelId = domain === 'ai' ? 'llm' : domain;
    expect(container.querySelector(`[data-testid="settings-${panelId}-section"]`)).toHaveProperty('hidden', false);
  });
  it('shows one domain at a time while retaining add and credential actions', () => {
    const { container, onSttServiceChange, onAiProviderSourceChange } = renderSection();
    const text = container.querySelector('[data-testid="settings-llm-section"]');
    const stt = container.querySelector('[data-testid="settings-stt-section"]');
    expect(stt).toHaveProperty('hidden', true);
    act(() => fireEvent.click(getByRole(container, 'tab', { name: 'Speech-to-Text' })));
    expect(text).toHaveProperty('hidden', true);
    expect(stt).toHaveProperty('hidden', false);
    expect(container.querySelector('[data-testid="byok-add-toggle"]')).not.toBeNull();
    expect(onSttServiceChange).not.toHaveBeenCalled();
    expect(onAiProviderSourceChange).not.toHaveBeenCalled();
  });
});
