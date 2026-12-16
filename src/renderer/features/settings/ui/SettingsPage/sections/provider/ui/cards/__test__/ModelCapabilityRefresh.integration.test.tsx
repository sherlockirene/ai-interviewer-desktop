import i18n from 'i18n';
// @vitest-environment jsdom
// 中文：真实列表响应经公共补齐、设置、UI、任务冻结到 Provider 请求体的闭环。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { listProviderModels, resolveOpenAiStyleModels, resolveDashScopeModels } from 'preload/ai/aiValidation';
import { createByokModelCatalogRefresher } from 'renderer/features/settings/hooks/validation/provider/byokModelCatalogRefresh';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { replaceModelCapabilitiesForSource, resolveModelCapabilitiesForSource } from 'shared/ai/modelCapabilities';
import { resolveAiTaskExecutionPolicyFromSettings } from 'renderer/application/flows/ai/resolveAiTaskExecutionPolicyFromSettings';
import { createProvider as createDeepSeekProvider } from 'lib/ai/providers/deepseek';
import { createProvider as createAliyunProvider } from 'lib/ai/providers/aliyun';
import { TaskModelParametersControl } from '../TaskModelParametersControl';
import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import type { AiTaskParameterOverride } from 'lib/ai/types';

afterEach(() => {
  cleanup();
  useSettingsStore.setState({ ...DEFAULT_SETTINGS });
  vi.unstubAllGlobals();
});

describe('云端能力发现到任务参数闭环', () => {
  it.each(['deepseek', 'aliyun'] as const)('%s 已有目录仍补齐，选择参数后冻结并翻译原生请求', async providerId => {
    const modelId = providerId === 'deepseek' ? 'deepseek-flash' : 'qwen3.6-flash';
    const credential = { secretsProfileId: 'fixture-profile', credentialId: 'fixture-credential' };
    const binding = createCapabilityBinding({ domain: 'ai', providerId, serviceId: 'llm', source: 'byok', ...credential, modelId, validation: 'valid' });
    useSettingsStore.setState({ ...DEFAULT_SETTINGS });
    useSettingsStore.getState().setCapabilityRoute(binding);
    useSettingsStore.getState().setCapabilityModelCatalog('ai', providerId, 'byok', [modelId], credential);
    const originalSelection = structuredClone(useSettingsStore.getState().capabilitySelectionByDomain);
    // 中文：响应仅含用户提供过的能力字段，不包含真实凭据。
    const payload = providerId === 'deepseek'
      ? { data: [{ id: modelId, context_window: 1048576, max_output_tokens: 393216,
          effort: { supported_levels: ['low', 'high', 'max'], default_level: 'high' } }] }
      : { output: { models: [{ model: modelId, capabilities: ['TG', 'Reasoning'],
          model_info: { context_window: 1000000, max_output_tokens: 65536, max_reasoning_tokens: 131072 } }] } };
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => new Response(JSON.stringify(
      init?.method === 'GET' ? payload : providerId === 'deepseek'
        ? { choices: [{ message: { content: 'ok' } }] }
        : { output: { choices: [{ message: { content: 'ok' } }] }, usage: { input_tokens: 1, output_tokens: 1 } }
    )));
    vi.stubGlobal('fetch', fetchMock);
    const refresh = createByokModelCatalogRefresher({
      getModelCatalogs: () => useSettingsStore.getState().capabilityModelCatalogs,
      getModelCapabilities: () => useSettingsStore.getState().aiModelCapabilitiesBySource,
      resolveRuntimeCredential: async () => ({ apiKey: 'fixture', baseUrl: 'https://provider.example/v1' }),
      listProviderModels: async () => listProviderModels({
        config: { apiKey: 'fixture', baseUrl: 'https://provider.example/v1', model: '' },
        strategy: { endpointPath: '/models', modelDomains: ['ai'],
          modelResolver: providerId === 'deepseek' ? 'openai' : 'dashscope',
          resolveModels: providerId === 'deepseek' ? resolveOpenAiStyleModels : resolveDashScopeModels,
          resolveHeaders: () => undefined, mapError: () => ({ code: 'retryable' }), requireApiKey: true },
      }),
      replaceModelCatalogs: (id, source, catalogs, identity) => {
        for (const domain of ['ai', 'embedding'] as const) {
          if (catalogs[domain]) useSettingsStore.getState().setCapabilityModelCatalog(domain, id, source, catalogs[domain], identity);
        }
      },
      replaceModelCapabilities: (id, capabilities, identity) => useSettingsStore.getState().setAiModelCapabilitiesBySource(
        replaceModelCapabilitiesForSource({ current: useSettingsStore.getState().aiModelCapabilitiesBySource,
          providerId: id, source: 'byok', credential: identity, capabilities })
      ),
      getLegacyBaseUrl: () => '',
    });
    await refresh(providerId, credential.credentialId, credential.secretsProfileId, 'ai', { force: true });
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(useSettingsStore.getState().capabilitySelectionByDomain).toEqual(originalSelection);
    const capabilities = resolveModelCapabilitiesForSource({ modelCapabilitiesBySource: useSettingsStore.getState().aiModelCapabilitiesBySource,
      providerId, source: 'byok', credential });
    expect(capabilities?.[modelId]?.contextWindowTokens).toBeGreaterThan(0);
    let override: AiTaskParameterOverride | null = null;
    render(<TaskModelParametersControl taskType="interview-answer" providerId={providerId} bindingId={binding.bindingId}
      modelId={modelId} modelCapability={capabilities?.[modelId]} reasoning={{ mode: 'enabled' }}
      defaultMaxOutputTokens={8192} text={SETTINGS_PAGE_TEXT.providerSettings.available.taskModelOverrides}
      onChange={value => { override = value; }} />);
    fireEvent.click(screen.getByTestId('ai-task-parameters-summary'));
    if (providerId === 'deepseek') {
      fireEvent.click(screen.getByRole('button', { name: `${i18n.t('page.providerSettings.available.taskParameters.effort', { ns: 'settings' })}：${i18n.t('page.providerSettings.available.taskParameters.max', { ns: 'settings' })}` }));
      expect(override).toMatchObject({ reasoning: { mode: 'enabled', effort: 'max' } });
    } else {
      expect(screen.queryByRole('slider', { name: i18n.t('page.providerSettings.available.taskParameters.effort', { ns: 'settings' }) })).toBeNull();
      const control = document.querySelector('#ai-reasoning-budget');
      expect(control).toBeTruthy();
      fireEvent.click(within(control as HTMLElement).getByRole('button', { name: /2048/ }));
      expect(override).toMatchObject({ reasoning: { mode: 'enabled', budgetTokens: 2048 } });
    }
    useSettingsStore.setState({ aiTaskParameterConfig: { [binding.bindingId]: { [modelId]: { 'interview-answer': override ?? {} } } } });
    const policy = resolveAiTaskExecutionPolicyFromSettings({ taskType: 'interview-answer' });
    const frozenReasoning = structuredClone(policy.reasoning);
    useSettingsStore.setState({ aiDefaultReasoning: { mode: 'disabled' } });
    expect(policy.reasoning).toEqual(frozenReasoning);
    const provider = (providerId === 'deepseek' ? createDeepSeekProvider : createAliyunProvider)({
      apiKey: 'fixture', model: modelId, baseUrl: 'https://provider.example/v1', modelCapabilities: capabilities,
    }, () => undefined);
    await provider.generate({ prompt: 'fixture', reasoning: policy.reasoning, resourcePolicy: policy.resourcePolicy });
    const body = JSON.parse(String(fetchMock.mock.calls.at(-1)?.[1]?.body));
    expect(body.model).toBe(modelId);
    if (providerId === 'deepseek') expect(body).toMatchObject({ reasoning_effort: 'max', thinking: { type: 'enabled' } });
    else expect(body.parameters).toMatchObject({ enable_thinking: true, thinking_budget: 2048 });
  });
});
