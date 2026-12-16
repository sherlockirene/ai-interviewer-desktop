import { afterEach, expect, it, vi } from 'vitest';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { capabilityHealthRegistry } from 'renderer/application/domain/providers/capabilityHealthRegistry';
import { PreloadAiFacade } from '../preload/aiFacade';

afterEach(() => vi.unstubAllGlobals());
it('真实请求失败后按冻结服务身份记录健康状态，供后续路由使用', async () => {
  const binding = createCapabilityBinding({ domain: 'ai', providerId: 'deepseek', serviceId: 'llm', source: 'byok', secretsProfileId: 'p', credentialId: 'facade-test', modelId: 'chat', validation: 'valid' });
  const baseUrl = 'https://api.deepseek.com';
  const input = { question: 'test', selectionSnapshot: { binding, baseUrl } };
  vi.stubGlobal('window', { App: { ai: { executeAiTask: vi.fn().mockRejectedValue({ code: 'retryable', reason: 'network_error' }) } } });
  await expect(new PreloadAiFacade().executeAiTask(input)).rejects.toMatchObject({ code: 'retryable' });
  expect(capabilityHealthRegistry.get(JSON.stringify([binding.bindingId, binding.modelId, baseUrl]), Date.now()).status).toBe('unavailable');
});
it('流式请求真实失败也记录对应绑定，取消不覆盖健康', () => {
  const binding = createCapabilityBinding({ domain: 'ai', providerId: 'deepseek', serviceId: 'llm', source: 'byok', secretsProfileId: 'p', credentialId: 'stream-facade', modelId: 'chat', validation: 'valid' });
  const baseUrl = 'https://api.deepseek.com';
  const input = { question: 'test', selectionSnapshot: { binding, baseUrl } };
  let emit!: (event: { type: 'error'; error: { code: string; reason: string } }) => void;
  vi.stubGlobal('window', { App: { ai: { streamAiTask: vi.fn((_input, onEvent) => { emit = onEvent; return { cancel: vi.fn(), unsubscribe: vi.fn() }; }) } } });
  new PreloadAiFacade().streamAiTask(input, vi.fn());
  emit({ type: 'error', error: { code: 'retryable', reason: 'network_error' } });
  const key = JSON.stringify([binding.bindingId, binding.modelId, baseUrl]);
  expect(capabilityHealthRegistry.get(key, Date.now()).status).toBe('unavailable');
});
