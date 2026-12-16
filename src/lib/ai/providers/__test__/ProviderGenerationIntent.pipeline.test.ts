// 设置动作、冻结预算与最终 HTTP 请求体的串行矩阵；外部网络仅使用可控协议响应。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAiSettingsActions } from 'renderer/store/settings/actions/aiSettingsActions';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import type { SettingsState } from 'renderer/store/settings/settingsStore.types';
import { resolveAiTaskExecutionPolicyFromSettings } from 'renderer/application/flows/ai/resolveAiTaskExecutionPolicyFromSettings';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';
import type { AuthModelCapability } from 'shared/auth/types';
import type { AiProviderTransport } from '../../AiProvider';
import type { AiTaskType } from '../../types';
import { OllamaAiProvider } from '../ollama/OllamaProvider';
import { createProvider as createDeepSeek } from '../deepseek';
import { createDashScopeNativeProvider } from '../dashscope/dashScopeNativeCore';

/** 中文：同一个意图的三种协议，不复制供应商生产适配算法。 */
const cases = [
  { providerId: 'ollama', model: 'qwen3:8b' },
  { providerId: 'deepseek', model: 'deepseek-flash' },
  { providerId: 'aliyun', model: 'qwen3-max' },
  { providerId: 'aliyun', model: 'qwen3.6-flash-2026-04-16' },
  { providerId: 'aliyun', model: 'qwen3.8-max' },
  { providerId: 'aliyun', model: 'qwen3.8-flash' },
];
const matrix = cases.flatMap(provider =>
  (['byok', 'server'] as const).flatMap(source =>
    (['wait', 'stream'] as const).flatMap(mode =>
      [false, true].flatMap(thinking =>
        (['toggle', 'fixed_on', 'fixed_off'] as const).flatMap(control =>
          (['interview-answer', 'review-plan-generation'] as const).map(taskType =>
            ({ ...provider, source, mode, thinking, taskType, control }))
        )
      )
    )
  )
);

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('设置生成意图到 Provider HTTP 的闭环', () => {
  it.each(matrix)('$providerId/$source/$mode/$thinking/$taskType/$control', async row => {
    /** 中文：固定控制故意提供冲突默认值，协议必须遵从固定方向而非默认或旧偏好。 */
    const effectiveThinking = row.control === 'toggle' ? row.thinking : row.control === 'fixed_on';
    /** 中文：执行与界面共同使用来源、档案、凭据隔离的能力快照。 */
    const capability: AuthModelCapability = {
      maxOutputTokens: 65536, contextWindowTokens: 262144,
      runtimeContextWindowConfigurable: row.providerId === 'ollama',
      reasoning: { supported: true, control: row.control,
        defaultEnabled: row.control === 'toggle' ? false : !effectiveThinking,
        ...(row.providerId === 'aliyun' ? { maxOutputTokens: 1024 } : {}) },
    };
    const binding = createCapabilityBinding({ domain: 'ai', serviceId: 'llm',
      providerId: row.providerId, source: row.source, modelId: row.model,
      validation: 'valid',
      ...(row.source === 'byok' ? { secretsProfileId: 'test-profile', credentialId: 'test-credential' } : {}),
    });
    const credentialKey = createCapabilityCredentialKey({ secretsProfileId: 'test-profile', credentialId: 'test-credential' });
    /** 中文：运行真实设置动作；内存 setter 代替 Electron 持久化，不模拟策略计算。 */
    let settings: SettingsState = { ...DEFAULT_SETTINGS,
      capabilityBindingsById: { [binding.bindingId]: binding },
      capabilitySelectionByDomain: { ai: { domain: 'ai', bindingId: binding.bindingId, modelId: row.model } },
      aiTaskParameterConfig: {}, aiDefaultReasoning: { mode: 'model_default' },
      aiModelCapabilitiesBySource: { [row.providerId]: row.source === 'server'
        ? { server: { [row.model]: capability } }
        : { byok: { [credentialKey]: { [row.model]: capability } } } },
    } as SettingsState;
    const actions = createAiSettingsActions(updater => {
      settings = { ...settings, ...(typeof updater === 'function' ? updater(settings) : updater) };
    });
    actions.setAiDefaultMaxOutputTokens(8192);
    actions.setAiDefaultReasoning({ mode: row.thinking ? 'enabled' : 'disabled' });
    const configured = row.taskType === 'interview-answer' ? 8192 : 4096;
    actions.setAiTaskParameterOverride(binding.bindingId, row.model, row.taskType as AiTaskType, {
      contextWindowTokens: 32768,
      ...(row.taskType === 'interview-answer' ? {} : { maxOutputTokens: configured }),
    });
    const frozen = resolveAiTaskExecutionPolicyFromSettings({ taskType: row.taskType, snapshot: settings });
    actions.setAiDefaultMaxOutputTokens(16384);
    actions.setAiDefaultReasoning({ mode: row.thinking ? 'disabled' : 'enabled' });
    expect(frozen.selectionSnapshot?.binding.source).toBe(row.source);
    expect(frozen.selectionSnapshot?.binding.modelId).toBe(row.model);
    expect(frozen.selectionSnapshot?.reasoning?.enabled).toBe(effectiveThinking);
    const config = { apiKey: 'test-key', baseUrl: 'https://provider.test', model: row.model,
      modelCapabilities: { [row.model]: frozen.selectionSnapshot!.modelCapability! } };
    const provider: AiProviderTransport = row.providerId === 'ollama'
      ? new OllamaAiProvider(config)
      : row.providerId === 'deepseek'
        ? createDeepSeek(config, () => undefined)
        : createDashScopeNativeProvider({ ...config, temperature: 0.2, providerId: 'aliyun', displayName: 'DashScope' });
    const frame = { model: row.model, message: { role: 'assistant', content: 'ok' }, done: true,
      choices: [{ message: { content: 'ok' }, delta: { content: 'ok' }, finish_reason: 'stop' }],
      output: { choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }] } };
    const fetchMock = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) =>
      new Response(row.mode === 'wait' || row.providerId === 'ollama'
        ? `${JSON.stringify(frame)}\n`
        : `data: ${JSON.stringify(frame)}\n\ndata: [DONE]\n\n`, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const request = { prompt: 'pipeline question', reasoning: { enabled: frozen.selectionSnapshot!.reasoning?.enabled! },
      resourcePolicy: frozen.resourcePolicy };
    const result = row.mode === 'wait' ? await provider.generate(request)
      : await provider.generateStream!(request, () => undefined);
    expect(result.rawText).toBe('ok');
    expect(fetchMock).toHaveBeenCalledOnce();
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(body.model).toBe(row.model);
    if (row.providerId === 'ollama') {
      expect(body).toMatchObject({ think: effectiveThinking, options: { num_predict: configured, num_ctx: 32768 } });
      expect(result._streamDebug).toMatchObject({ generationIntent: { applied: { options: { num_predict: configured, num_ctx: 32768 } } } });
    } else if (row.providerId === 'deepseek') {
      expect(body).toMatchObject({ max_tokens: configured, thinking: { type: effectiveThinking ? 'enabled' : 'disabled' } });
      expect(body).not.toHaveProperty('max_completion_tokens');
    } else {
      expect(body.parameters.enable_thinking).toBe(effectiveThinking);
      if (row.model === 'qwen3-max') {
        expect(body.parameters.max_tokens).toBe(effectiveThinking ? 1024 : configured);
        if (effectiveThinking) expect(body.parameters.thinking_budget).toBe(configured / 2);
        else expect(body.parameters).not.toHaveProperty('thinking_budget');
        expect(body.parameters).not.toHaveProperty('max_completion_tokens');
      } else {
        expect(body.parameters.max_completion_tokens).toBe(configured);
        expect(body.parameters).not.toHaveProperty('max_tokens');
        expect(body.parameters).not.toHaveProperty('thinking_budget');
      }
    }
  });
});
