// @vitest-environment jsdom
// 中文：真实任务行点击经设置动作、冻结策略到真实 Adapter 请求体；只替换持久化和外部网络。
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import i18n from 'i18n';
import { createAiSettingsActions } from 'renderer/store/settings/actions/aiSettingsActions';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import type { SettingsState } from 'renderer/store/settings/settingsStore.types';
import { resolveAiTaskExecutionPolicyFromSettings } from 'renderer/application/flows/ai/resolveAiTaskExecutionPolicyFromSettings';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';
import type { AuthModelCapability } from 'shared/auth/types';
import { SUPPORTED_AI_TASK_TYPES } from 'lib/ai/taskTypes';
import { OllamaAiProvider } from 'lib/ai/providers/ollama/OllamaProvider';
import { createProvider as createDeepSeek } from 'lib/ai/providers/deepseek';
import { createDashScopeNativeProvider } from 'lib/ai/providers/dashscope/dashScopeNativeCore';
import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import { TaskModelSettingsSection } from '../TaskModelSettingsSection';

/** 中文：三个生产协议、两套 BYOK 凭据及 Server 来源、全部业务任务的交叉矩阵。 */
const matrix = [
  { providerId: 'ollama', base: 'qwen3:8b', model: 'qwen3:14b' },
  { providerId: 'deepseek', base: 'deepseek-flash', model: 'deepseek-v4-pro' },
  { providerId: 'aliyun', base: 'qwen-plus', model: 'qwen3-max' },
].flatMap(provider => ['key-a', 'key-b', 'server'].flatMap(identity =>
  SUPPORTED_AI_TASK_TYPES.map(taskType => ({ ...provider, identity, taskType }))));
const tr = (/** 中文：正式参数控件文案。 */ key: string) =>
  i18n.t(`page.providerSettings.available.taskParameters.${key}`, { ns: 'settings' });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('正式任务设置到请求协议闭环', () => {
  it.each(matrix)('$providerId/$identity/$taskType', async row => {
    // 中文：连续同步 React 矩阵让出一轮事件循环供串行 runner 上报结果，不延长业务超时。
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    const source = row.identity === 'server' ? 'server' : 'byok';
    const credential = { secretsProfileId: 'test-profile', credentialId: row.identity };
    const credentialKey = createCapabilityCredentialKey(credential);
    const binding = createCapabilityBinding({ domain: 'ai', serviceId: 'llm', providerId: row.providerId,
      source, modelId: row.base, validation: 'valid', ...(source === 'byok' ? credential : {}) });
    /** 中文：能力快照隔离来源和凭据，协议名称不在 UI 内推断。 */
    const capability: AuthModelCapability = { contextWindowTokens: 262144, maxOutputTokens: 65536,
      runtimeContextWindowConfigurable: row.providerId === 'ollama',
      reasoning: { supported: true, defaultEnabled: true,
        ...(row.providerId === 'aliyun' ? { maxOutputTokens: 65536, maxBudgetTokens: 131072 } : { efforts: ['low', 'high', 'max'], defaultEffort: 'high' }) } };
    const capabilities = { [row.base]: capability, [row.model]: capability };
    let settings = { ...DEFAULT_SETTINGS, capabilityBindingsById: { [binding.bindingId]: binding },
      capabilitySelectionByDomain: { ai: { domain: 'ai', bindingId: binding.bindingId, modelId: row.base } },
      capabilitySelectionByTask: {}, aiTaskParameterConfig: {}, aiDefaultReasoning: { mode: 'enabled' },
      aiDefaultMaxOutputTokens: 8192,
      capabilityModelCatalogs: { ai: { [row.providerId]: source === 'server' ? { server: [row.base, row.model] }
        : { byok: { [credentialKey]: [row.base, row.model] } } } },
      aiModelCapabilitiesBySource: { [row.providerId]: source === 'server' ? { server: capabilities }
        : { byok: { [credentialKey]: capabilities } } },
    } as SettingsState;
    let refresh: () => void = () => undefined;
    const actions = createAiSettingsActions(updater => {
      settings = { ...settings, ...(typeof updater === 'function' ? updater(settings) : updater) };
      refresh();
    });
    function Harness() {
      const [, setRevision] = useState(0);
      refresh = () => setRevision(value => value + 1);
      const taskSelection = settings.capabilitySelectionByTask[row.taskType];
      return <TaskModelSettingsSection providerId={row.providerId} source={source}
        selectedByokKeyId={credential.credentialId} selectedByokSecretsProfileId={credential.secretsProfileId}
        selectedModel={row.base} modelOptions={[row.base, row.model]} modelCapabilities={capabilities}
        taskModelOverrides={taskSelection ? { [row.taskType]: taskSelection.modelId } : {}}
        aiTaskParameterConfig={settings.aiTaskParameterConfig} aiDefaultReasoning={settings.aiDefaultReasoning}
        aiDefaultMaxOutputTokens={settings.aiDefaultMaxOutputTokens} text={SETTINGS_PAGE_TEXT.providerSettings.available}
        onTaskModelOverrideChange={actions.setAiTaskCapabilityModel}
        onTaskResourceOverrideChange={actions.setAiTaskParameterOverride} />;
    }
    render(<Harness />);
    for (const scene of document.querySelectorAll('[data-task-scene]')) fireEvent.click(scene);
    fireEvent.click(within(document.querySelector(`[data-ai-task-type="${row.taskType}"]`) as HTMLElement).getByTestId('ai-task-parameters-summary'));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByRole('combobox'), { target: { value: row.model } });
    fireEvent.click(within(dialog).getByRole('switch', { name: tr('inheritGeneration') }));
    fireEvent.click(within(dialog).getByRole('button', { name: `${SETTINGS_PAGE_TEXT.providerSettings.available.taskModelOverrides.maxGeneration}：4096` }));
    fireEvent.click(within(dialog).getByRole('switch', { name: tr('customWindow') }));
    fireEvent.click(within(dialog).getByRole('button', { name: `${tr('customWindow')}：32768` }));
    fireEvent.click(within(dialog).getByRole('radio', { name: tr('custom') }));
    if (row.providerId === 'aliyun') {
      fireEvent.click(within(document.querySelector('#ai-reasoning-budget') as HTMLElement).getByRole('button', { name: /：2048$/ }));
    } else fireEvent.click(within(dialog).getByRole('button', { name: `${tr('effort')}：${tr('max')}` }));
    const frozen = resolveAiTaskExecutionPolicyFromSettings({ taskType: row.taskType, snapshot: settings });
    const selected = frozen.selectionSnapshot;
    expect(selected?.binding).toMatchObject({ source, providerId: row.providerId, modelId: row.model });
    if (source === 'byok') expect(selected?.binding).toMatchObject(credential);
    else expect(selected?.binding.credentialId).toBeFalsy();
    expect(frozen.resourcePolicy).toMatchObject({ maxOutputTokens: 4096, contextWindowTokens: 32768 });
    expect(settings.aiTaskParameterConfig[selected!.binding.bindingId]?.[row.model]?.[row.taskType]).toMatchObject({ maxOutputTokens: 4096 });
    expect(Object.keys(settings.capabilitySelectionByTask)).toEqual([row.taskType]);
    // 中文：发起后再改全局设置，已冻结请求不能跟随变化或影响其他任务。
    fireEvent.keyDown(window, { key: 'Escape' });
    act(() => {
      actions.setAiDefaultMaxOutputTokens(16384);
      actions.setAiDefaultReasoning({ mode: 'disabled' });
    });
    expect(frozen.reasoning?.enabled).toBe(true);
    const config = { model: row.model, baseUrl: 'https://fixture.test', apiKey: 'fixture', modelCapabilities: capabilities };
    const provider = row.providerId === 'ollama' ? new OllamaAiProvider(config)
      : row.providerId === 'deepseek' ? createDeepSeek(config, () => undefined)
      : createDashScopeNativeProvider({ ...config, providerId: 'aliyun', displayName: 'DashScope', temperature: 0.2 });
    const frame = { message: { role: 'assistant', content: 'ok' }, done: true,
      choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }],
      output: { choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }] } };
    const fetchMock = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response(JSON.stringify(frame)));
    vi.stubGlobal('fetch', fetchMock);
    await provider.generate({ prompt: 'fixture', reasoning: frozen.reasoning, resourcePolicy: frozen.resourcePolicy });
    expect(fetchMock).toHaveBeenCalledOnce();
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    if (row.providerId === 'ollama') expect(body).toMatchObject({ model: row.model, think: 'max', options: { num_ctx: 32768, num_predict: 4096 } });
    else if (row.providerId === 'deepseek') expect(body).toMatchObject({ model: row.model, max_tokens: 4096, reasoning_effort: 'max', thinking: { type: 'enabled' } });
    // 中文：原生分离式协议把总额度 4096 拆为思考 2048 与回答 2048，而非重复使用总额度。
    else expect(body).toMatchObject({ model: row.model, parameters: { max_tokens: 2048, enable_thinking: true, thinking_budget: 2048 } });
  });
});
