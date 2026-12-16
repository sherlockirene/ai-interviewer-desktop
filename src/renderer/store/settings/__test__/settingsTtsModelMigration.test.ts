/** 中文：Local 模型升级仅迁移设置引用，保留其他来源及用户音色。 */
import { expect, it } from 'vitest';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { useSettingsStore } from '../useSettingsStore';

it('升级 INT8 绑定和选择为 FP32，保留音色、关闭偏好和其他能力', async () => {
  const old = createCapabilityBinding({ domain: 'tts', providerId: 'local-kokoro', serviceId: 'kokoro-v1_1-int8', modelId: 'kokoro-v1_1-int8', source: 'local', validation: 'valid' });
  const cloud = createCapabilityBinding({ domain: 'tts', providerId: 'aliyun', serviceId: 'qwen-tts', modelId: 'qwen3-tts-flash', source: 'byok', secretsProfileId: 'user', credentialId: 'ref', validation: 'valid' });
  const input = { capabilityBindingsById: { [old.bindingId]: old, [cloud.bindingId]: cloud }, capabilitySelectionByDomain: { tts: { domain: 'tts', bindingId: old.bindingId, modelId: old.modelId } }, selectedServiceByDomain: { tts: { 'local-kokoro': old.serviceId } }, selectedModelByDomain: { tts: { 'local-kokoro': old.modelId } }, ttsVoiceByService: { '["local-kokoro","kokoro-v1_1-int8"]': '46', '["aliyun","qwen-tts"]': 'Ethan' }, ttsAutoReadEnabled: false };
  const migrate = useSettingsStore.persist.getOptions().migrate!;
  const next = await migrate(input, 25) as typeof input;
  const binding = Object.values(next.capabilityBindingsById).find(item => item.providerId === 'local-kokoro')!;
  expect(binding.serviceId).toBe('kokoro-v1_1');
  expect(binding.modelId).toBe('kokoro-v1_1');
  expect(next.capabilitySelectionByDomain.tts).toEqual({ domain: 'tts', bindingId: binding.bindingId, modelId: binding.modelId });
  expect(next.capabilityBindingsById[old.bindingId]).toBeUndefined();
  expect(next.capabilityBindingsById[cloud.bindingId]).toEqual(cloud);
  expect(next.selectedServiceByDomain.tts['local-kokoro']).toBe('kokoro-v1_1');
  expect(next.selectedModelByDomain.tts['local-kokoro']).toBe('kokoro-v1_1');
  expect(next.ttsVoiceByService).toEqual({ '["local-kokoro","kokoro-v1_1"]': '46', '["aliyun","qwen-tts"]': 'Ethan' });
  expect(next.ttsAutoReadEnabled).toBe(false);
  expect(await migrate(next, 25)).toEqual(next);
  expect(input.capabilityBindingsById[old.bindingId]).toEqual(old);
});
