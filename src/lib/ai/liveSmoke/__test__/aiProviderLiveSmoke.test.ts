import { describe, expect, it, vi } from 'vitest';
import type { AiProviderTransport } from '../../AiProvider';
import {
  parseLiveProviderIds,
  resolveLiveProviderConfig,
  runAiProviderLiveSmoke,
} from '../aiProviderLiveSmoke';

describe('AI Provider 真实冒烟验证', () => {
  it('未显式选择 Provider 时拒绝执行且不触发网络能力', async () => {
    const createProvider = vi.fn();

    const report = await runAiProviderLiveSmoke({
      providerIds: [],
      resolveConfig: () => {
        throw new Error('不应读取配置');
      },
      createProvider,
    });

    expect(report.exitCode).toBe(2);
    expect(report.results).toEqual([]);
    expect(createProvider).not.toHaveBeenCalled();
  });

  it('去重并拒绝未知 Provider', () => {
    expect(parseLiveProviderIds('ollama, openai,ollama')).toEqual([
      'ollama',
      'openai',
    ]);
    expect(() => parseLiveProviderIds('ollama,unknown')).toThrow(
      '不支持的 Provider: unknown'
    );
  });

  it('只从显式环境变量解析配置且不会返回密钥字段', () => {
    const config = resolveLiveProviderConfig('openai', {
      AI_LIVE_OPENAI_API_KEY: 'secret-value',
      AI_LIVE_OPENAI_MODEL: 'gpt-test',
      AI_LIVE_OPENAI_BASE_URL: 'https://example.test/v1/',
    });

    expect(config).toMatchObject({
      providerId: 'openai',
      model: 'gpt-test',
      baseUrl: 'https://example.test/v1',
      apiKey: 'secret-value',
    });
    expect(JSON.stringify(config.publicSummary)).not.toContain('secret-value');
  });

  it('缺少必需模型或密钥时在请求前失败', () => {
    expect(() => resolveLiveProviderConfig('ollama', {})).toThrow(
      '缺少 AI_LIVE_OLLAMA_MODEL'
    );
    expect(() =>
      resolveLiveProviderConfig('openai', {
        AI_LIVE_OPENAI_MODEL: 'gpt-test',
      })
    ).toThrow('缺少 AI_LIVE_OPENAI_API_KEY');
  });

  it('严格串行执行选择的 Provider 并验证结构化响应', async () => {
    let active = 0;
    let maxActive = 0;
    const order: string[] = [];
    const createProvider = vi.fn((config: { providerId: string }) => {
      const provider: AiProviderTransport = {
        generate: async request => {
          active += 1;
          maxActive = Math.max(maxActive, active);
          order.push(`start:${config.providerId}`);
          expect(request.outputJsonSchema).toBeDefined();
          expect(request.resourcePolicy?.maxOutputTokens).toBe(128);
          await Promise.resolve();
          order.push(`end:${config.providerId}`);
          active -= 1;
          return { rawText: '{"status":"ok"}' };
        },
      };
      return provider;
    });

    const report = await runAiProviderLiveSmoke({
      providerIds: ['ollama', 'openai'],
      resolveConfig: providerId => ({
        providerId,
        model: `${providerId}-model`,
        baseUrl: 'https://example.test',
        apiKey: 'secret-value',
        publicSummary: {
          providerId,
          model: `${providerId}-model`,
          endpointOrigin: 'https://example.test',
        },
      }),
      createProvider,
    });

    expect(maxActive).toBe(1);
    expect(order).toEqual([
      'start:ollama',
      'end:ollama',
      'start:openai',
      'end:openai',
    ]);
    expect(report.exitCode).toBe(0);
    expect(report.results.map(result => result.status)).toEqual([
      'passed',
      'passed',
    ]);
    expect(JSON.stringify(report)).not.toContain('secret-value');
  });

  it('超时会中止当前请求并继续汇总后续 Provider', async () => {
    let observedAbort = false;
    const createProvider = vi.fn(
      (
        config: { providerId: string },
        signalProvider: () => AbortSignal | undefined
      ): AiProviderTransport => ({
        generate: async () => {
          if (config.providerId === 'ollama') {
            await new Promise<void>(resolve => {
              signalProvider()?.addEventListener('abort', () => {
                observedAbort = true;
                resolve();
              });
            });
            throw new Error('request aborted with secret-value');
          }
          return { rawText: '{"status":"ok"}' };
        },
      })
    );

    const report = await runAiProviderLiveSmoke({
      providerIds: ['ollama', 'openai'],
      timeoutMs: 5,
      resolveConfig: providerId => ({
        providerId,
        model: 'model',
        baseUrl: 'https://example.test',
        apiKey: 'secret-value',
        publicSummary: {
          providerId,
          model: 'model',
          endpointOrigin: 'https://example.test',
        },
      }),
      createProvider,
    });

    expect(observedAbort).toBe(true);
    expect(report.exitCode).toBe(1);
    expect(report.results.map(result => result.status)).toEqual([
      'failed',
      'passed',
    ]);
    expect(report.results[0]?.message).toBe('请求超时');
    expect(JSON.stringify(report)).not.toContain('secret-value');
  });
});
