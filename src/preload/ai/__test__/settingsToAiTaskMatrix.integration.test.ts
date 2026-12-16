import { SUPPORTED_AI_TASK_TYPES } from 'lib/ai/taskTypes';
import type {
  AiProviderTransportResult,
  AiTaskExecutionMode,
  AiTaskStreamEvent,
  AiTaskType,
} from 'lib/ai/types';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { resolveAiTaskExecutionPolicyFromSettings } from 'renderer/application/flows/ai/resolveAiTaskExecutionPolicyFromSettings';
import { partializeSettingsSnapshot } from 'renderer/store/settings/settingsStorePersist';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { BYOK_SECRETS_IPC_CHANNELS } from 'shared/secrets/ipc';
import { SETTINGS_IPC_CHANNELS } from 'shared/settings/ipc';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';
// 中文：真实设置 Store 到真实 Provider HTTP 请求的任务/模式回归矩阵。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAiAPI } from './aiApiTestHarness';

let invokeMock: ReturnType<typeof vi.fn>;
vi.mock('electron', () => ({
  ipcRenderer: { invoke: (...args: unknown[]) => invokeMock(...args) },
}));

/** 中文：用两种真实兼容协议 Adapter 检验公共选择接线，不替换选择器。 */
const PROVIDERS = ['openai', 'deepseek', 'ollama', 'aliyun'] as const;
/** 中文：测试使用保留域名，所有网络请求均在本进程被拦截。 */
const ENDPOINTS = {
  openai: 'https://openai.route-test.example/v1',
  deepseek: 'https://deepseek.route-test.example/v1',
  ollama: 'https://ollama.route-test.example',
  aliyun: 'https://aliyun.route-test.example/api/v1',
} as const;
type ProviderId = (typeof PROVIDERS)[number];
/** 中文：单个用例明确区分业务任务、传输模式和设置模型意图。 */
type RouteCase = {
  /** 中文：本次设置选中的 Provider。 */
  providerId: ProviderId;
  /** 中文：本次业务输入携带的任务。 */
  taskType: AiTaskType;
  /** 中文：真实 Preload 的等待或流式入口。 */
  mode: AiTaskExecutionMode;
  /** 中文：是否设置独立模型后再恢复跟随默认。 */
  inherit: boolean;
};
const ROUTE_CASES: RouteCase[] = PROVIDERS.flatMap(providerId =>
  SUPPORTED_AI_TASK_TYPES.flatMap(taskType =>
    (['wait', 'stream'] as const).flatMap(mode =>
      [false, true].map(inherit => ({ providerId, taskType, mode, inherit }))
    )
  )
);

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(complete => {
    resolve = complete;
  });
  return { promise, resolve };
};

const selectRoute = (
  /** 中文：用户明确选择的 Provider，而不是运行时默认 Provider。 */
  providerId: ProviderId,
  /** 中文：当前已验证凭据的非敏感标识。 */
  credentialId: string,
  /** 中文：设置层要保存的基础模型。 */
  modelId: string,
  /** 中文：当前凭据可见目录额外声明的任务模型。 */
  taskModel = modelId
) => {
  const settings = useSettingsStore.getState();
  const credential = {
    secretsProfileId: `profile-${credentialId}`,
    credentialId,
  };
  settings.setCapabilityModelCatalog(
    'ai',
    providerId,
    'byok',
    [...new Set([modelId, taskModel])],
    credential
  );
  settings.setCapabilityRoute(
    createCapabilityBinding({
      domain: 'ai',
      providerId,
      serviceId: 'llm',
      source: 'byok',
      ...credential,
      modelId,
      validation: 'valid',
    })
  );
  return credential;
};

const executeTask = (
  /** 中文：使用生产装配创建的完整 AI API。 */
  api: ReturnType<typeof createAiAPI>,
  /** 中文：业务任务和请求模式，不参与 Provider 选择。 */
  input: Pick<RouteCase, 'taskType' | 'mode'>,
  /** 中文：用于并发隔离的独立请求作用域。 */
  scopeKey: string,
  /** 中文：仅观察真实流事件，不生成或修改事件。 */
  events: AiTaskStreamEvent[] = []
): Promise<AiProviderTransportResult> => {
  const policy = resolveAiTaskExecutionPolicyFromSettings({
    taskType: input.taskType,
    snapshot: useSettingsStore.getState(),
  });
  const request = {
    question: '只返回测试文本',
    resourcePolicy: policy.resourcePolicy,
    selectionSnapshot: policy.selectionSnapshot,
    requestMeta: {
      taskType: input.taskType,
      scopeKey,
      cancelPolicy: 'parallel' as const,
    },
  };
  if (input.mode === 'wait') return api.executeAiTask(request);
  return new Promise((resolve, reject) => {
    api.streamAiTask(request, event => {
      events.push(event);
      if (event.type === 'done') resolve(event.result);
      if (event.type === 'error') reject(event.error);
    });
  });
};

const createNetworkBoundary = () => {
  const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as {
      model: string;
      stream?: boolean;
    };
    const response = {
      id: `response-${body.model}`,
      object: 'chat.completion',
      model: body.model,
      choices: [
        {
          index: 0,
          message: { role: 'assistant', content: '结果正确' },
          finish_reason: 'stop',
        },
      ],
      usage: { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5 },
    };
    if (url.startsWith(ENDPOINTS.ollama)) {
      const result = {
        model: body.model,
        message: { role: 'assistant', content: '结果正确' },
        done: true,
        done_reason: 'stop',
        prompt_eval_count: 3,
        eval_count: 2,
      };
      return new Response(JSON.stringify(result) + (body.stream ? '\n' : ''), {
        headers: {
          'content-type': body.stream
            ? 'application/x-ndjson'
            : 'application/json',
        },
      });
    }
    if (url.startsWith(ENDPOINTS.aliyun)) {
      const streaming =
        new Headers(init.headers).get('X-DashScope-SSE') === 'enable';
      const result = {
        request_id: 'test-request',
        output: { choices: response.choices },
        usage: { input_tokens: 3, output_tokens: 2, total_tokens: 5 },
      };
      return new Response(
        streaming
          ? `data: ${JSON.stringify(result)}\n\n`
          : JSON.stringify(result),
        {
          headers: {
            'content-type': streaming
              ? 'text/event-stream'
              : 'application/json',
          },
        }
      );
    }
    if (!body.stream)
      return new Response(JSON.stringify(response), {
        headers: { 'content-type': 'application/json' },
      });
    return new Response(
      [
        `data: ${JSON.stringify({ ...response, object: 'chat.completion.chunk', choices: [{ index: 0, delta: { content: '结果正确' }, finish_reason: null }] })}`,
        `data: ${JSON.stringify({ ...response, object: 'chat.completion.chunk', choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] })}`,
        'data: [DONE]',
        '',
      ].join('\n\n'),
      { headers: { 'content-type': 'text/event-stream' } }
    );
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const assertRequest = (
  /** 中文：实际 Adapter 发到网络边界的请求，不是预先构造的 Route。 */
  call: [string, RequestInit],
  /** 中文：用户选择的 Provider。 */
  providerId: ProviderId,
  /** 中文：用户选择的凭据。 */
  credentialId: string,
  /** 中文：请求应当使用的最终模型。 */
  model: string,
  /** 中文：请求应当使用的真实传输模式。 */
  mode: AiTaskExecutionMode,
  /** 中文：冻结请求应使用的生成上限，默认继承测试设置。 */
  maxOutputTokens = 1024,
  /** 中文：DashScope 模型已声明支持合计额度时的原生字段，与开关无关。 */
  totalThinkingLimit = false
) => {
  expect(call[0]).toBe(
    `${ENDPOINTS[providerId]}${providerId === 'ollama' ? '/api/chat' : providerId === 'aliyun' ? '/services/aigc/text-generation/generation' : '/chat/completions'}`
  );
  expect(new Headers(call[1].headers).get('authorization')).toBe(
    `Bearer test-${credentialId}`
  );
  const body = JSON.parse(String(call[1].body));
  if (providerId === 'ollama') {
    expect(body).toMatchObject({
      model,
      stream: mode === 'stream',
      options: { num_predict: maxOutputTokens },
    });
    expect(body.options.num_ctx).toBeGreaterThan(maxOutputTokens);
    expect(body.options.num_ctx).toBeLessThan(maxOutputTokens + 1000);
    return;
  }
  if (providerId === 'aliyun') {
    expect(body).toMatchObject({
      model,
      parameters: { [totalThinkingLimit ? 'max_completion_tokens' : 'max_tokens']: maxOutputTokens },
    });
    expect(new Headers(call[1].headers).get('X-DashScope-SSE')).toBe(
      mode === 'stream' ? 'enable' : null
    );
    return;
  }
  expect(body).toMatchObject({
    model,
    stream: mode === 'stream',
    [providerId === 'deepseek' ? 'max_tokens' : 'max_completion_tokens']:
      maxOutputTokens,
  });
};

beforeEach(() => {
  useSettingsStore.setState({
    ...DEFAULT_SETTINGS,
    aiDefaultMaxOutputTokens: 1024,
    providerConfigs: {
      ...DEFAULT_SETTINGS.providerConfigs,
      openai: { baseUrl: ENDPOINTS.openai, model: 'stale-openai-model' },
      deepseek: { baseUrl: ENDPOINTS.deepseek, model: 'stale-deepseek-model' },
      ollama: { baseUrl: ENDPOINTS.ollama, model: 'stale-ollama-model' },
      aliyun: { baseUrl: ENDPOINTS.aliyun, model: 'stale-aliyun-model' },
    },
  });
  invokeMock = vi.fn(async (channel: string, ...args: unknown[]) => {
    if (channel === SETTINGS_IPC_CHANNELS.getItem)
      return JSON.stringify({
        state: partializeSettingsSnapshot(useSettingsStore.getState()),
        version: 20,
      });
    if (channel === BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential)
      return {
        apiKey: `test-${args[1]}`,
        baseUrl: ENDPOINTS[args[0] as ProviderId],
      };
    throw new Error(`unexpected_test_ipc:${channel}`);
  });
});
afterEach(() => {
  useSettingsStore.setState({ ...DEFAULT_SETTINGS });
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('设置唯一真相源 → 所有文本任务 → 实际 HTTP 请求', () => {
  it.each(
    (['ollama', 'deepseek', 'aliyun'] as const).flatMap(providerId =>
      SUPPORTED_AI_TASK_TYPES.flatMap(taskType =>
        (['wait', 'stream'] as const).map(mode => ({ providerId, taskType, mode }))
      )
    )
  )('$providerId/$taskType/$mode 任务思考覆盖到原生请求体且恢复继承', async row => {
    const fetchMock = createNetworkBoundary();
    const model = row.providerId === 'aliyun' ? 'qwen-flash' : 'thinking-model';
    const credential = selectRoute(row.providerId, 'thinking-key', model);
    const settings = useSettingsStore.getState();
    settings.setAiDefaultReasoning({ mode: 'disabled' });
    settings.setAiModelCapabilitiesBySource({ [row.providerId]: { byok: {
      [createCapabilityCredentialKey(credential)]: { [model]: {
        maxOutputTokens: 8192, generationLimit: 'total',
        reasoning: { supported: true, control: 'toggle', defaultEnabled: false,
          ...(row.providerId === 'deepseek' ? { efforts: ['low', 'high', 'max'] as ('low' | 'high' | 'max')[] } : {}),
        },
      } },
    } } });
    const bindingId = useSettingsStore.getState().capabilitySelectionByDomain.ai!.bindingId;
    settings.setAiTaskParameterOverride(bindingId, model, row.taskType, {
      maxOutputTokens: 512, reasoning: { mode: 'enabled', ...(row.providerId === 'deepseek' ? { effort: 'high' } : {}) },
    });
    const api = createAiAPI();
    await executeTask(api, row, 'thinking-override');
    assertRequest(fetchMock.mock.calls[0], row.providerId, 'thinking-key', model, row.mode, 512, row.providerId === 'aliyun');
    const body = JSON.parse(String(fetchMock.mock.calls[0][1].body));
    if (row.providerId === 'ollama') expect(body.think).toBe(true);
    if (row.providerId === 'deepseek') expect(body).toMatchObject({ thinking: { type: 'enabled' }, reasoning_effort: 'high' });
    if (row.providerId === 'aliyun') expect(body.parameters.enable_thinking).toBe(true);
    settings.setAiTaskParameterOverride(bindingId, model, row.taskType, null);
    await executeTask(api, row, 'thinking-inherit');
    assertRequest(fetchMock.mock.calls[1], row.providerId, 'thinking-key', model, row.mode, 1024, row.providerId === 'aliyun');
    const inheritedBody = JSON.parse(String(fetchMock.mock.calls[1][1].body));
    if (row.providerId === 'ollama') expect(inheritedBody.think).toBe(false);
    if (row.providerId === 'deepseek') {
      expect(inheritedBody.thinking).toEqual({ type: 'disabled' });
      expect(inheritedBody).not.toHaveProperty('reasoning_effort');
    }
    if (row.providerId === 'aliyun') expect(inheritedBody.parameters.enable_thinking).toBe(false);
  });
  it.each(
    PROVIDERS.flatMap(providerId =>
      (['wait', 'stream'] as const).map(mode => ({ providerId, mode }))
    )
  )('$providerId/$mode 任务生成覆盖与恢复继承使用统一设置动作', async row => {
    const fetchMock = createNetworkBoundary();
    const model = row.providerId === 'aliyun' ? 'qwen-flash' : 'budget-model';
    selectRoute(row.providerId, 'budget-key', model);
    const settings = useSettingsStore.getState();
    const bindingId = settings.capabilitySelectionByDomain.ai!.bindingId;
    settings.setAiTaskParameterOverride(
      bindingId,
      model,
      'interview-answer',
      {
        maxOutputTokens: 256,
      }
    );
    const api = createAiAPI();
    await executeTask(
      api,
      { ...row, taskType: 'interview-answer' },
      'override'
    );
    assertRequest(
      fetchMock.mock.calls[0],
      row.providerId,
      'budget-key',
      model,
      row.mode,
      256
    );
    settings.setAiTaskParameterOverride(
      bindingId,
      model,
      'interview-answer',
      null
    );
    await executeTask(api, { ...row, taskType: 'interview-answer' }, 'inherit');
    assertRequest(
      fetchMock.mock.calls[1],
      row.providerId,
      'budget-key',
      model,
      row.mode
    );
  });
  it.each(ROUTE_CASES)(
    '$providerId/$taskType/$mode/inherit=$inherit 使用设置冻结的凭据和模型',
    /** 中文：每行通过相同生产调用链检验一种任务和设置组合。 */
    async row => {
      const fetchMock = createNetworkBoundary();
      const credentialId = `credential-${row.providerId}-${row.taskType}`;
      const baseModel =
        row.providerId === 'aliyun' ? 'qwen-flash' : `${row.providerId}-base`;
      const taskModel =
        row.providerId === 'aliyun'
          ? 'qwen-plus'
          : `${row.providerId}-${row.taskType}`;
      const credential = selectRoute(
        row.providerId,
        credentialId,
        baseModel,
        taskModel
      );
      const settings = useSettingsStore.getState();
      settings.setAiTaskCapabilityModel(row.taskType, taskModel);
      if (row.inherit) settings.setAiTaskCapabilityModel(row.taskType, null);
      const selected =
        useSettingsStore.getState().capabilitySelectionByTask[row.taskType];
      expect(selected?.modelId).toBe(row.inherit ? undefined : taskModel);

      const events: AiTaskStreamEvent[] = [];
      const result = await executeTask(
        createAiAPI(),
        row,
        `matrix-${row.taskType}`,
        events
      );
      expect(result.rawText).toBe('结果正确');
      expect(result.provider?.id).toBe(row.providerId);
      expect(result.model).toBe(row.inherit ? baseModel : taskModel);
      expect(fetchMock).toHaveBeenCalledOnce();
      assertRequest(
        fetchMock.mock.calls[0],
        row.providerId,
        credentialId,
        row.inherit ? baseModel : taskModel,
        row.mode
      );
      expect(invokeMock).toHaveBeenCalledWith(
        BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential,
        row.providerId,
        credentialId,
        ENDPOINTS[row.providerId],
        credential.secretsProfileId
      );
      if (row.mode === 'stream') {
        expect(events.some(event => event.type === 'text-delta')).toBe(true);
        expect(events.filter(event => event.type === 'done')).toHaveLength(1);
        expect(
          events.some(
            event => event.type === 'fallback' || event.type === 'error'
          )
        ).toBe(false);
      }
    }
  );

  it.each(
    PROVIDERS.flatMap(providerId =>
      (['wait', 'stream'] as const).map(mode => ({ providerId, mode }))
    )
  )('$providerId/$mode 在途切换设置只影响新请求', async row => {
    const fetchMock = createNetworkBoundary();
    const credentialRequested = deferred<void>();
    const oldCredential = deferred<{ apiKey: string; baseUrl: string }>();
    const originalInvoke = invokeMock.getMockImplementation();
    if (!originalInvoke) throw new Error('test_ipc_not_initialized');
    invokeMock.mockImplementation((channel: string, ...args: unknown[]) => {
      if (
        channel === BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential &&
        args[1] === 'old-key'
      ) {
        credentialRequested.resolve();
        return oldCredential.promise;
      }
      return originalInvoke(channel, ...args);
    });
    const oldModel = row.providerId === 'aliyun' ? 'qwen-flash' : 'old-model';
    selectRoute(row.providerId, 'old-key', oldModel);
    const api = createAiAPI();
    const oldRequest = executeTask(
      api,
      { ...row, taskType: 'interview-answer' },
      'old-request'
    );
    await credentialRequested.promise;
    const nextProvider = row.providerId === 'openai' ? 'deepseek' : 'openai';
    selectRoute(nextProvider, 'new-key', 'new-model');
    useSettingsStore.getState().setAiDefaultMaxOutputTokens(512);
    const newResult = await executeTask(
      api,
      { ...row, taskType: 'interview-answer' },
      'new-request'
    );
    oldCredential.resolve({
      apiKey: 'test-old-key',
      baseUrl: ENDPOINTS[row.providerId],
    });
    const oldResult = await oldRequest;
    expect(fetchMock).toHaveBeenCalledTimes(2);
    assertRequest(
      fetchMock.mock.calls[0],
      nextProvider,
      'new-key',
      'new-model',
      row.mode,
      512
    );
    assertRequest(
      fetchMock.mock.calls[1],
      row.providerId,
      'old-key',
      oldModel,
      row.mode
    );
    expect(oldResult.provider?.id).toBe(row.providerId);
    expect(newResult.provider?.id).toBe(nextProvider);
    expect(invokeMock).toHaveBeenCalledWith(
      BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential,
      row.providerId,
      'old-key',
      ENDPOINTS[row.providerId],
      'profile-old-key'
    );
    expect(invokeMock).toHaveBeenCalledWith(
      BYOK_SECRETS_IPC_CHANNELS.resolveAiRuntimeCredential,
      nextProvider,
      'new-key',
      ENDPOINTS[nextProvider],
      'profile-new-key'
    );
  });
});
