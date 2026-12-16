/** 中文：验证删除资源时只清理对应的正式 Local 能力选择。 */
import { expect, it } from 'vitest';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { LOCAL_MODEL_CATALOG } from 'shared/localModels/catalog';
import type { LocalModelSnapshot } from 'shared/localModels/types';
import { resolveDeletedLocalModelSelectionDomain } from '../localModelSelectionCleanup';

const localModel: LocalModelSnapshot = {
  model: {
    id: 'local-kokoro',
    capability: 'tts',
    runtime: { directory: 'runtime', version: '1', requiredFiles: [], targets: [] },
    name: 'Kokoro',
    version: 'v1.1-zh-fp32',
    sizeBytes: 1,
    files: [],
  },
  phase: 'missing',
  downloadedBytes: 0,
};

it('删除当前选中的对应 Local 模型后清空其能力域选择', () => {
  const binding = createCapabilityBinding({
    domain: 'tts',
    providerId: 'local-kokoro',
    serviceId: 'kokoro-v1_1',
    source: 'local',
    modelId: 'kokoro-v1_1',
    validation: 'valid',
  });

  expect(
    resolveDeletedLocalModelSelectionDomain({
      snapshot: localModel,
      selection: { domain: 'tts', bindingId: binding.bindingId },
      bindings: { [binding.bindingId]: binding },
    })
  ).toBe('tts');
});

it('所有内置 Local 能力都按同一资源身份规则清理选择', () => {
  for (const model of LOCAL_MODEL_CATALOG) {
    const serviceId =
      model.capability === 'ocr'
        ? 'ocr'
        : model.capability === 'stt'
          ? 'streaming-zipformer-zh-int8'
          : 'kokoro-v1_1';
    const binding = createCapabilityBinding({
      domain: model.capability,
      providerId: model.id,
      serviceId,
      source: 'local',
      modelId: model.id,
      validation: 'valid',
    });

    expect(
      resolveDeletedLocalModelSelectionDomain({
        snapshot: { model, phase: 'missing', downloadedBytes: 0 },
        selection: {
          domain: model.capability,
          bindingId: binding.bindingId,
        },
        bindings: { [binding.bindingId]: binding },
      })
    ).toBe(model.capability);
  }
});

it('保留云端选择以及其他本地模型的选择', () => {
  const cloudBinding = createCapabilityBinding({
    domain: 'tts',
    providerId: 'aliyun',
    serviceId: 'qwen-tts',
    source: 'byok',
    modelId: 'qwen3-tts-flash',
    credentialId: 'credential-1',
    secretsProfileId: 'default',
    validation: 'valid',
  });

  expect(
    resolveDeletedLocalModelSelectionDomain({
      snapshot: localModel,
      selection: { domain: 'tts', bindingId: cloudBinding.bindingId },
      bindings: { [cloudBinding.bindingId]: cloudBinding },
    })
  ).toBeNull();

  const otherLocalBinding = createCapabilityBinding({
    domain: 'tts',
    providerId: 'local-other-tts',
    serviceId: 'other-tts',
    source: 'local',
    modelId: 'other-tts',
    validation: 'valid',
  });
  expect(
    resolveDeletedLocalModelSelectionDomain({
      snapshot: localModel,
      selection: { domain: 'tts', bindingId: otherLocalBinding.bindingId },
      bindings: { [otherLocalBinding.bindingId]: otherLocalBinding },
    })
  ).toBeNull();
});

it('删除失败且资源仍就绪时保留原选择', () => {
  const binding = createCapabilityBinding({
    domain: 'tts',
    providerId: 'local-kokoro',
    serviceId: 'kokoro-v1_1',
    source: 'local',
    modelId: 'kokoro-v1_1',
    validation: 'valid',
  });
  expect(
    resolveDeletedLocalModelSelectionDomain({
      snapshot: { ...localModel, phase: 'ready' },
      selection: { domain: 'tts', bindingId: binding.bindingId },
      bindings: { [binding.bindingId]: binding },
    })
  ).toBeNull();
});
