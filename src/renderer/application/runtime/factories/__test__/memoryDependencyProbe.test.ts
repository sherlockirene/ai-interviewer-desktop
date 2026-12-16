// 中文：轻量探测只检查当前 Ollama 服务和模型，不生成向量。
import { expect, it, vi } from 'vitest';
import { probeOllamaEmbedding } from '../memoryDependencyProbe';

it('不同凭据不共享服务探测结果', async () => {
  const list = vi.fn(async () => ({ ok: true, models: ['m'] }));
  const credential = vi.fn(async () => ({ apiKey: 'fixture', baseUrl: 'https://example.test' }));
  const target = { model: 'm', baseUrl: 'https://example.test', credentialId: 'first', secretsProfileId: 'p' };
  await Promise.all([probeOllamaEmbedding(target, { credential, list }), probeOllamaEmbedding({ ...target, credentialId: 'second' }, { credential, list })]);
  expect(list).toHaveBeenCalledTimes(2);
});

it('限流不能误判成服务离线', async () => {
  const target = { model: 'm', baseUrl: 'https://example.test', credentialId: 'rate', secretsProfileId: 'p' };
  const result = await probeOllamaEmbedding(target, { credential: async () => ({ apiKey: 'x', baseUrl: target.baseUrl }), list: async () => ({ ok: false, error: { code: 'retryable', reason: 'rate_limited' } }) });
  expect(result).toBe('unknown');
});

it('同一服务与凭据的并发探测合并目录请求并分别核对模型', async () => {
  let finish!: (value: { ok: boolean; models: string[] }) => void;
  const list = vi.fn(() => new Promise<{ ok: boolean; models: string[] }>(resolve => { finish = resolve; }));
  const credential = vi.fn(async () => ({ apiKey: '', baseUrl: 'http://localhost:11434' }));
  const target = { model: 'chat', baseUrl: 'http://localhost:11434', credentialId: 'shared', secretsProfileId: 'p' };
  const first = probeOllamaEmbedding(target, { credential, list });
  const second = probeOllamaEmbedding({ ...target, model: 'embed' }, { credential, list });
  await vi.waitFor(() => expect(list).toHaveBeenCalledTimes(1));
  finish({ ok: true, models: ['chat'] });
  expect(await Promise.all([first, second])).toEqual(['ok', 'model_missing']);
});

it('识别离线、模型缺失和恢复', async () => {
  const credential = vi.fn(async () => ({ apiKey: '', baseUrl: 'http://localhost:11434' }));
  const list = vi.fn().mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce({ ok: true, models: ['other:latest'] }).mockResolvedValueOnce({ ok: true, models: ['nomic:latest'] });
  const target = { model: 'nomic:latest', baseUrl: 'http://localhost:11434', credentialId: 'one', secretsProfileId: 'default' };
  expect(await probeOllamaEmbedding(target, { credential, list })).toBe('service_unavailable');
  expect(await probeOllamaEmbedding(target, { credential, list })).toBe('model_missing');
  expect(await probeOllamaEmbedding(target, { credential, list })).toBe('ok');
  expect(list).toHaveBeenCalledTimes(3);
});

it('Ollama 无标签模型名与 latest 标签等价', async () => {
  const credential = vi.fn(async () => ({ apiKey: '', baseUrl: 'http://localhost:11434' }));
  const list = vi.fn(async () => ({ ok: true, models: ['nomic:latest'] }));
  expect(await probeOllamaEmbedding({ model: 'nomic', baseUrl: '', credentialId: 'one', secretsProfileId: 'default' }, { credential, list })).toBe('ok');
});

it('凭据读取卡住时有界结束并允许后续重试', async () => {
  vi.useFakeTimers();
  const result = probeOllamaEmbedding({ model: 'm', baseUrl: '', credentialId: 'one', secretsProfileId: 'default' }, { credential: () => new Promise(() => {}), list: vi.fn() });
  await vi.advanceTimersByTimeAsync(5000);
  await expect(result).resolves.toBe('unknown');
  vi.useRealTimers();
});
