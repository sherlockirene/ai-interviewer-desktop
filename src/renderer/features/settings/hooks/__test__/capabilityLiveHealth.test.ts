// 中文：实时检测仅应用于同一连接与凭据，不混淆模型能力。
import { expect, it } from 'vitest';
import { resolveCapabilityLiveIssue } from 'renderer/features/settings/hooks/capabilityLiveHealth';

it('只把同凭据的 Ollama 服务异常投影到文本和向量卡片', () => {
  const target = { providerId: 'ollama', source: 'byok' as const, credentialId: 'c', secretsProfileId: 'p', modelId: 'embed' };
  const card = { domain: 'ai' as const, providerId: 'ollama', source: 'byok' as const, credentialId: 'c', secretsProfileId: 'p', modelId: 'chat' };
  expect(resolveCapabilityLiveIssue(card, target, 'service_unavailable')).toBe('service_unavailable');
  expect(resolveCapabilityLiveIssue({ ...card, credentialId: 'other' }, target, 'service_unavailable')).toBeUndefined();
  expect(resolveCapabilityLiveIssue(card, target, 'model_missing')).toBeUndefined();
  expect(resolveCapabilityLiveIssue({ ...card, domain: 'embedding', modelId: 'embed' }, target, 'model_missing')).toBe('model_missing');
  expect(resolveCapabilityLiveIssue({ ...card, domain: 'embedding', modelId: 'other' }, target, 'model_missing')).toBeUndefined();
});
