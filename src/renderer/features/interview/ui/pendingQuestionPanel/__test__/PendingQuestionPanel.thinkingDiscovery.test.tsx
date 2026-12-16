// 中文：发现到的能力进入正式设置 Binding，真实按钮和发送意图必须一致。
// @vitest-environment jsdom
import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import i18n from 'i18n';
import { discoverOllamaModelCapabilities } from 'lib/ai/providers/ollama/ollamaModelCapabilities';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { setupPendingQuestionPanelTestEnv, renderPanel, findButtonByLabel, flushEffects } from './PendingQuestionPanel.test-utils';

setupPendingQuestionPanelTestEnv();

describe('PendingQuestionPanel 思考发现接线', () => {
  it('任意 Ollama 模型从 thinking 能力标记发现可用开关', async () => {
    const model = 'third-party-thinking-model:latest';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({ capabilities: ['tools', 'thinking', 'completion'] }),
          { status: 200 }
        )
      )
    );
    const modelCapabilities = await discoverOllamaModelCapabilities({
      config: { baseUrl: 'http://ollama.invalid', apiKey: '', model },
      models: [model],
    });
    vi.unstubAllGlobals();

    const credential = { secretsProfileId: 'default', credentialId: 'test-key' };
    const binding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'ollama',
      serviceId: 'llm',
      source: 'byok',
      modelId: model,
      validation: 'valid',
      ...credential,
    });
    useSettingsStore.getState().setCapabilityRoute(binding);
    useSettingsStore.setState({
      aiModelCapabilitiesBySource: {
        ollama: {
          byok: {
            [createCapabilityCredentialKey(credential)]: modelCapabilities,
          },
        },
      },
    });

    const { container } = renderPanel({
      pendingQuestion: { text: 'question', source: 'user', timestamp: 1 },
      sttState: 'idle',
      selectedSessionId: 'session-test',
    });
    const toggle = container.querySelector<HTMLButtonElement>(
      '[data-testid="ai-reasoning-toggle"]'
    );
    expect(toggle?.disabled).toBe(false);
    const before = toggle?.getAttribute('aria-pressed');
    act(() => toggle?.click());
    expect(toggle?.getAttribute('aria-pressed')).toBe(
      before === 'true' ? 'false' : 'true'
    );
  });

  it('QA 快捷关闭保留强度偏好，再开启时恢复且不写入其他任务', () => {
    const credential = { secretsProfileId: 'default', credentialId: 'test-key' };
    const binding = createCapabilityBinding({ domain: 'ai', providerId: 'ollama', serviceId: 'llm', source: 'byok', modelId: 'fixture-model', validation: 'valid', ...credential });
    useSettingsStore.getState().setCapabilityRoute(binding);
    useSettingsStore.setState({ aiModelCapabilitiesBySource: { ollama: { byok: { [createCapabilityCredentialKey(credential)]: { 'fixture-model': { reasoning: { supported: true, control: 'toggle', efforts: ['low', 'high'], defaultEnabled: true } } } } } } });
    useSettingsStore.getState().setAiTaskParameterOverride(binding.bindingId, 'fixture-model', 'interview-answer', { maxOutputTokens: 4096, reasoning: { mode: 'enabled', effort: 'high' } });
    const { container } = renderPanel({ pendingQuestion: { text: 'question', source: 'user', timestamp: 1 }, sttState: 'idle', selectedSessionId: 'session-test' });
    const toggle = container.querySelector<HTMLButtonElement>('[data-testid="ai-reasoning-toggle"]');
    act(() => toggle?.click());
    expect(useSettingsStore.getState().aiTaskParameterConfig[binding.bindingId]?.['fixture-model']?.['interview-answer']).toEqual({ maxOutputTokens: 4096, reasoning: { mode: 'disabled', effort: 'high' } });
    act(() => toggle?.click());
    expect(useSettingsStore.getState().aiTaskParameterConfig[binding.bindingId]?.['fixture-model']?.['interview-answer']?.reasoning).toEqual({ mode: 'enabled', effort: 'high' });
    expect(useSettingsStore.getState().aiTaskParameterConfig[binding.bindingId]?.['fixture-model']?.['replay-card-review']).toBeUndefined();
  });
  it.each([
    { values: [false, true], default: false, fixed: false, enabled: false },
    { values: ['low', 'medium', 'high'], default: 'medium', fixed: true, enabled: true },
    { values: [true], default: true, fixed: true, enabled: true },
  ])('官方控制 $values 决定按钮而非旧偏好', async sample => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ capabilities: ['completion', 'thinking'], thinking: sample }), { status: 200 })));
    const modelCapabilities = await discoverOllamaModelCapabilities({ config: { baseUrl: 'http://ollama.invalid', apiKey: '', model: 'fixture-model' }, models: ['fixture-model'] });
    vi.unstubAllGlobals();
    const credential = { secretsProfileId: 'default', credentialId: 'test-key' };
    useSettingsStore.setState({
      aiModelCapabilitiesBySource: { ollama: { byok: { [createCapabilityCredentialKey(credential)]: modelCapabilities } } },
      aiDefaultReasoning: { mode: 'disabled' },
    });
    useSettingsStore.getState().setCapabilityRoute(createCapabilityBinding({
      domain: 'ai', providerId: 'ollama', serviceId: 'llm', source: 'byok', modelId: 'fixture-model', validation: 'valid', ...credential,
    }));
    const onGetAnswer = vi.fn();
    const { container } = renderPanel({ pendingQuestion: { text: 'question', source: 'user', timestamp: 1 }, sttState: 'idle', selectedSessionId: 'session-test', onGetAnswer });
    const toggle = container.querySelector<HTMLButtonElement>('[data-testid="ai-reasoning-toggle"]');
    expect(toggle).not.toBeNull();
    expect(toggle?.disabled).toBe(sample.fixed);
    expect(toggle?.getAttribute('aria-pressed')).toBe(String(sample.enabled));
    if (sample.fixed) {
      expect(
        toggle?.parentElement?.querySelector('[role="tooltip"]')?.textContent
      ).toBe(i18n.t('pendingQuestionPanel.actions.reasoningFixedOn', { ns: 'interview' }));
      act(() => toggle?.click());
      expect(useSettingsStore.getState().aiDefaultReasoning.mode).toBe('disabled');
    }
    const send = findButtonByLabel(container, 'Send AI request');
    expect(send).toBeTruthy();
    act(() => send?.click());
    await flushEffects();
    expect(onGetAnswer).toHaveBeenCalledWith('question', expect.objectContaining({ reasoning: { enabled: sample.enabled } }), expect.any(String), null);
  });
});
