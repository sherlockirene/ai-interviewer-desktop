import { expect, it, vi } from 'vitest';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { publishOllamaStartupCatalog } from '../ollamaStartupCatalog';
it('启动成功共享本地目录并保留正确凭据身份，失败不清空目录', () => {
  const binding = createCapabilityBinding({ domain: 'ai', providerId: 'ollama', serviceId: 'llm', source: 'byok', secretsProfileId: 'p', credentialId: 'o', modelId: 'gemma', validation: 'valid' });
  const write = vi.fn();
  const state = { capabilitySelectionByDomain: { ai: { bindingId: binding.bindingId, modelId: 'gemma' } }, capabilityBindingsById: { [binding.bindingId]: binding }, providerConfigs: { ollama: { baseUrl: 'http://localhost:11434' } }, setCapabilityModelCatalog: write } as unknown as Parameters<typeof publishOllamaStartupCatalog>[0]['settings'];
  const input = { settings: state, binding, model: 'gemma', baseUrl: 'http://localhost:11434' };
  publishOllamaStartupCatalog({ ...input, result: { ok: false } });
  expect(write).not.toHaveBeenCalled();
  publishOllamaStartupCatalog({ ...input, result: { ok: true, modelCatalogsByDomain: { ai: ['gemma'], embedding: ['nomic'] } } });
  expect(write).toHaveBeenCalledWith('ai', 'ollama', 'byok', ['gemma'], { secretsProfileId: 'p', credentialId: 'o' });
  expect(write).toHaveBeenCalledWith('embedding', 'ollama', 'byok', ['nomic'], { secretsProfileId: 'p', credentialId: 'o' });
});
