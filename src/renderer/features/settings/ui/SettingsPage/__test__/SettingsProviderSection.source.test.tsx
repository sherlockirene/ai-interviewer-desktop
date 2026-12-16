// Provider source switching tests for SettingsProviderSection.
// @vitest-environment jsdom
import { act } from 'react';
import { describe, expect, it } from 'vitest';

import { SETTINGS_PAGE_TEXT } from '../text/settingsPageText';
import type { CapabilityBinding } from 'shared/capabilities/capabilitySelection';
import {
  renderSection,
  afterEachCleanup,
} from './SettingsProviderSection.fixtures';

afterEachCleanup();

describe('SettingsProviderSection - Provider Source Switching', () => {
  it('locks STT provider switching while listening and shows hint', async () => {
    const binding: CapabilityBinding = {
      /** 中文：模拟已验证的持续识别绑定，锁定只影响 UI 操作，不改变绑定真相源。 */
      bindingId: 'stt:tencent-asr:tencent-realtime:byok:account-a:',
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'tencent-realtime',
      source: 'byok',
      secretsProfileId: 'account-a',
      credentialId: 'key-a',
      validation: 'valid',
    };
    const { container } = renderSection({
      sttAvailableProviders: ['tencent-asr'],
      sttCapabilityBindings: [binding],
      sttCapabilitySelection: { domain: 'stt', bindingId: binding.bindingId },
      sttSwitchLocked: true,
    });
    expect(container.textContent).toContain(
      'STT is active. Stop recording before switching provider.'
    );

    const sttCard = container.querySelector(
      // 中文：实时业务默认高亮持续识别卡，测试按稳定 Service 身份定位选中卡。
      '[data-stt-provider-id="tencent-asr"][data-stt-service-id="tencent-realtime"]'
    );
    if (!sttCard) {
      throw new Error('STT provider card not found');
    }
    expect(sttCard.getAttribute('data-selected')).toBe('true');
    expect(sttCard.hasAttribute('tabindex')).toBe(false);
    const sourceButtons = Array.from(sttCard.querySelectorAll('button')).filter(
      button => {
        const text = button.textContent?.trim();
        return text === 'BYOK' || text === 'Server';
      }
    );
    expect(container.querySelector('[data-stt-provider-id] .capability-source-badge')).not.toBeNull();
    // 中文：单来源为静态标签；多来源分段操作若存在则必须全部锁定。
    for (const button of sourceButtons) {
      expect(button).toHaveProperty('disabled', true);
    }

    await act(async () => {
      sourceButtons[0]?.dispatchEvent(new Event('click', { bubbles: true }));
    });
  });

  it('supports switching provider source between byok and server', async () => {
    const { container, onAiProviderSourceChange } = renderSection({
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
    });
    const byokButton = container.querySelector(
      '[data-provider-id="openai"] fieldset button'
    );
    if (!byokButton) {
      throw new Error('BYOK source button not found');
    }

    await act(async () => {
      byokButton.dispatchEvent(new Event('click', { bubbles: true }));
    });

    expect(onAiProviderSourceChange).toHaveBeenCalledWith('openai', 'byok');
  });

  it('hides remove for server-only provider capability', () => {
    const { container } = renderSection({
      textAvailableProviders: ['ollama'],
      activeAiProvider: 'ollama',
      aiProviderOrigins: {
        openai: null,
        claude: null,
        aliyun: null,
        ollama: 'server',
      },
      aiProviderSourceCapabilities: {
        openai: { byok: false, server: false },
        claude: { byok: false, server: false },
        aliyun: { byok: false, server: false },
        ollama: { byok: false, server: true },
      },
      aiModelOptions: {
        openai: [],
        claude: [],
        aliyun: [],
        ollama: ['llama3'],
      },
      aiSelectedModels: {
        openai: '',
        claude: '',
        aliyun: '',
        ollama: 'llama3',
      },
      providerLastValidatedAt: {
        openai: null,
        claude: null,
        aliyun: null,
        ollama: Date.now(),
      },
      aiProviderErrors: {
        openai: null,
        claude: null,
        aliyun: null,
        ollama: null,
      },
    });
    const customCard = container.querySelector('[data-provider-id="ollama"]');
    if (!customCard) {
      throw new Error('Custom provider card not found');
    }
    const removeButton = Array.from(customCard.querySelectorAll('button')).find(
      button =>
        button.textContent?.trim() ===
        SETTINGS_PAGE_TEXT.providerSettings.available.remove
    );
    expect(removeButton).toBeUndefined();
  });

  it('keeps embedding card source badges/remove policy aligned with provider source', () => {
    const { container } = renderSection({
      embeddingAvailableProviders: ['ollama'],
      embeddingProviderOrigins: {
        openai: null,
        ollama: 'server',
      },
      embeddingProviderSourceCapabilities: {
        openai: { byok: true, server: false },
        ollama: { byok: false, server: true },
      },
      aiProviderOrigins: {
        openai: null,
        claude: null,
        aliyun: null,
        ollama: 'server',
      },
      aiProviderSourceCapabilities: {
        openai: { byok: true, server: false },
        claude: { byok: false, server: false },
        aliyun: { byok: false, server: false },
        ollama: { byok: false, server: true },
      },
    });
    const embeddingCard = container.querySelector(
      '[data-embedding-provider-id="ollama"]'
    );
    if (!embeddingCard) {
      throw new Error('Embedding provider card not found');
    }
    expect(embeddingCard.textContent).toContain('Server');
    const removeButton = Array.from(embeddingCard.querySelectorAll('button')).find(
      button =>
        button.textContent?.trim() ===
        SETTINGS_PAGE_TEXT.providerSettings.available.remove
    );
    expect(removeButton).toBeUndefined();
  });

  it('keeps embedding source independent from text provider source', () => {
    const { container } = renderSection({
      textAvailableProviders: ['ollama'],
      aiProviderOrigins: {
        openai: null,
        claude: null,
        aliyun: null,
        ollama: 'server',
      },
      aiProviderSourceCapabilities: {
        openai: { byok: false, server: false },
        claude: { byok: false, server: false },
        aliyun: { byok: false, server: false },
        ollama: { byok: false, server: true },
      },
      embeddingAvailableProviders: ['ollama'],
      embeddingProviderOrigins: {
        openai: null,
        ollama: 'byok',
      },
      embeddingProviderSourceCapabilities: {
        openai: { byok: false, server: false },
        ollama: { byok: true, server: true },
      },
      byokCredentialSummariesByProvider: {
        openai: [],
        claude: [],
        aliyun: [],
        ollama: [
          {
            credentialId: 'default1',
            displayMask: '****abcd',
            createdAt: Date.now(),
            updatedAt: Date.now(),
          },
        ],
      },
      aiByokSelectedKeyIds: {
        openai: '',
        claude: '',
        aliyun: '',
        ollama: 'default1',
      },
    });
    const embeddingCard = container.querySelector(
      '[data-embedding-provider-id="ollama"]'
    );
    if (!embeddingCard) {
      throw new Error('Embedding provider card not found');
    }
    expect(embeddingCard.textContent).toContain('BYOK');
    expect(embeddingCard.textContent).toContain('Server');
    const sourceButtons = embeddingCard.querySelectorAll('button');
    const byokButton = Array.from(sourceButtons).find(
      button => button.textContent?.trim() === 'BYOK'
    );
    const serverButton = Array.from(sourceButtons).find(
      button => button.textContent?.trim() === 'Server'
    );
    if (!byokButton || !serverButton) {
      throw new Error('Embedding source badges not found');
    }
    expect(byokButton.getAttribute('aria-pressed')).toBe('true');
    expect(serverButton.getAttribute('aria-pressed')).toBe('false');
  });
});
