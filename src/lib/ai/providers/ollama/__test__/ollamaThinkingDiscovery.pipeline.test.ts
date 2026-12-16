// 中文：官方控制元数据经公共能力和有效意图进入真实 Provider 请求体。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveModelCapabilityProfile } from 'shared/ai/modelCapabilities';
import { resolveAiGenerationIntent } from '../../../aiGenerationIntent';
import { OllamaAiProvider } from '../OllamaProvider';
import { discoverOllamaModelCapabilities } from '../ollamaModelCapabilities';

/** 中文：样本只裁剪 /api/show 的控制字段，不读取真实凭据。 */
const controls = [
  { name: '布尔开关', values: [false, true], default: false, state: 'supported', enabled: false, think: false },
  { name: '仅具名档位', values: ['low', 'medium', 'high'], default: 'high', state: 'fixed', enabled: true, think: 'high' },
  { name: '固定开启', values: [true], default: true, state: 'fixed', enabled: true, think: true },
  { name: '明确不支持', values: [false], default: false, state: 'unsupported', enabled: undefined, think: undefined },
  { name: '可关闭的具名档位', values: [false, 'low', 'high'], default: 'high', state: 'supported', enabled: false, think: false },
] as const;

describe('Ollama 思考控制发现闭环', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each(controls.flatMap(control => [false, true].flatMap(stream =>
    [false, true].map(preference => ({ ...control, stream, preference }))
  )))('$name / stream=$stream / preference=$preference', async sample => {
    const fetchMock = vi.fn(async (url: string | URL | Request, _init?: RequestInit) => {
      const payload = String(url).endsWith('/api/show')
        ? { capabilities: ['completion', 'thinking'], thinking: { values: sample.values, default: sample.default } }
        : { model: 'fixture-model', message: { role: 'assistant', content: '{"answer":"ok"}' }, done: true };
      return new Response(JSON.stringify(payload), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);
    const modelCapabilities = await discoverOllamaModelCapabilities({
      config: { baseUrl: 'http://ollama.invalid', apiKey: '', model: 'fixture-model' }, models: ['fixture-model'],
    });
    const profile = resolveModelCapabilityProfile({ providerId: 'ollama', model: 'fixture-model', modelCapabilities });
    expect(profile.reasoning.state).toBe(sample.state);
    const resolution = resolveAiGenerationIntent({
      capabilityProfile: profile,
      intent: { reasoning: { enabled: sample.preference }, resourcePolicy: { generationLimitScope: 'total', maxOutputTokens: 128 } },
    });
    const expectedEnabled = sample.state === 'supported' ? sample.preference : sample.enabled;
    expect(resolution.effective.reasoning?.enabled).toBe(expectedEnabled);
    expect(resolution.error).toBeUndefined();
    const provider = new OllamaAiProvider({ baseUrl: 'http://ollama.invalid', model: 'fixture-model', modelCapabilities });
    const request = { prompt: 'test', reasoning: { enabled: sample.preference }, resolvedGenerationIntent: resolution.effective };
    if (sample.stream) await provider.generateStream(request, () => undefined);
    else await provider.generate(request);
    const body = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body));
    const expectedThink = sample.state === 'supported'
      ? sample.preference ? sample.values.some(value => typeof value === 'string') ? sample.default : true : false
      : sample.think;
    expect(body.think).toBe(expectedThink);
    expect(body.options.num_predict).toBe(128);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([
    { model: 'openbmb/minicpm5:latest', enabled: false },
    { model: 'deepseek-r1:8b', enabled: true },
    { model: 'third-party-thinking-model:latest', enabled: true },
  ])(
    '仅有 thinking 能力标记时，为 $model 使用统一布尔控制请求',
    async ({ model, enabled }) => {
      const fetchMock = vi.fn(
        async (url: string | URL | Request, _init?: RequestInit) => {
          const payload = String(url).endsWith('/api/show')
            ? { capabilities: ['tools', 'thinking', 'completion'] }
            : {
                model,
                message: { role: 'assistant', content: '{"answer":"ok"}' },
                done: true,
              };
          return new Response(JSON.stringify(payload), { status: 200 });
        }
      );
      vi.stubGlobal('fetch', fetchMock);
      const modelCapabilities = await discoverOllamaModelCapabilities({
        config: { baseUrl: 'http://ollama.invalid', apiKey: '', model },
        models: [model],
      });
      const profile = resolveModelCapabilityProfile({
        providerId: 'ollama',
        model,
        modelCapabilities,
      });

      expect(modelCapabilities[model]?.reasoning).toMatchObject({
        available: true,
        supported: true,
        control: 'toggle',
      });
      expect(profile.reasoning.state).toBe('supported');
      const resolution = resolveAiGenerationIntent({
        capabilityProfile: profile,
        intent: { reasoning: { enabled } },
      });
      expect(resolution.effective.reasoning?.enabled).toBe(enabled);
      await new OllamaAiProvider({
        baseUrl: 'http://ollama.invalid',
        model,
        modelCapabilities,
      }).generate({
        prompt: 'test',
        reasoning: { enabled },
        resolvedGenerationIntent: resolution.effective,
      });
      expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body)).think).toBe(
        enabled
      );
    }
  );

  it('没有 thinking 能力标记时明确判定不支持', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({ capabilities: ['completion', 'vision'] }),
          { status: 200 }
        )
      )
    );
    const modelCapabilities = await discoverOllamaModelCapabilities({
      config: {
        baseUrl: 'http://ollama.invalid',
        apiKey: '',
        model: 'gemma3:4b',
      },
      models: ['gemma3:4b'],
    });
    expect(
      resolveModelCapabilityProfile({
        providerId: 'ollama',
        model: 'gemma3:4b',
        modelCapabilities,
      }).reasoning.state
    ).toBe('unsupported');
  });

  it.each([
    {},
    { values: [] },
    { values: [42], default: 42 },
    { values: ['custom-level'], default: 'custom-level' },
    { values: ['low', 'high'] },
    { values: [false, 'low'], default: 'invalid' },
    { values: [false, 'low'], default: false },
  ])('无法解释的 thinking 控制对象不被当成布尔控制：%j', async thinking => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({ capabilities: ['completion', 'thinking'], thinking }),
          { status: 200 }
        )
      )
    );
    const modelCapabilities = await discoverOllamaModelCapabilities({
      config: {
        baseUrl: 'http://ollama.invalid',
        apiKey: '',
        model: 'unknown-model',
      },
      models: ['unknown-model'],
    });
    const profile = resolveModelCapabilityProfile({
      providerId: 'ollama',
      model: 'unknown-model',
      modelCapabilities,
    });
    expect(profile.reasoning.state).toBe('unknown');
    expect(profile.reasoning.available).toBe(true);
  });

  it('Ollama 不因模型名称推断思考能力', () => {
    for (const model of [
      'qwen3:8b',
      'deepseek-r1:8b',
      'openbmb/minicpm5:latest',
      'gpt-oss:20b',
    ]) {
      expect(
        resolveModelCapabilityProfile({ providerId: 'ollama', model }).reasoning
          .state
      ).toBe('unknown');
    }
  });

  it('固定开启只禁止关闭，不丢失已声明支持的强度', () => {
    const resolution = resolveAiGenerationIntent({
      capabilityProfile: resolveModelCapabilityProfile({ providerId: 'ollama', model: 'level-model', modelCapabilities: {
        'level-model': { reasoning: { supported: true, control: 'fixed_on', defaultEffort: 'medium', efforts: ['low', 'medium', 'high'] } },
      } }),
      intent: { reasoning: { enabled: false, effort: 'high' } },
    });
    expect(resolution.effective.reasoning).toEqual({ enabled: true, effort: 'high' });
  });

  it.each([
    { values: [false, true], default: true, state: 'supported', think: true },
    { values: [false], default: false, state: 'unsupported', think: undefined },
  ])('明确的新控制 $values 不得继承已核实模型的旧档位或固定开启', async sample => {
    const fetchMock = vi.fn(async (url: string | URL | Request, _init?: RequestInit) => new Response(JSON.stringify(
      String(url).endsWith('/api/show')
        ? { capabilities: ['completion', 'thinking'], thinking: sample }
        : { message: { role: 'assistant', content: '{"answer":"ok"}' }, done: true }
    ), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const modelCapabilities = await discoverOllamaModelCapabilities({ config: { baseUrl: 'http://ollama.invalid', apiKey: '', model: 'gpt-oss:20b' }, models: ['gpt-oss:20b'] });
    const profile = resolveModelCapabilityProfile({ providerId: 'ollama', model: 'gpt-oss:20b', modelCapabilities });
    expect(profile.reasoning.state).toBe(sample.state);
    expect(profile.reasoning.defaultEffort).toBeUndefined();
    await new OllamaAiProvider({ baseUrl: 'http://ollama.invalid', model: 'gpt-oss:20b', modelCapabilities }).generate({ prompt: 'test', reasoning: { enabled: true } });
    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body)).think).toBe(sample.think);
  });
});
