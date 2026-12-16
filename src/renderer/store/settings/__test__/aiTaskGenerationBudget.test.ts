// 生成预算的设置动作、持久化和加载迁移回归测试。
import { describe, expect, it, vi } from 'vitest';

import { createAiSettingsActions } from '../actions/aiSettingsActions';
import { DEFAULT_SETTINGS, migrateSettingsSnapshot } from '../settingsStoreDefaults';
import { partializeSettingsSnapshot } from '../settingsStorePersist';
import type { SettingsState } from '../settingsStore.types';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';

const bindings = ['ollama', 'aliyun'].map((providerId, index) => createCapabilityBinding({ domain: 'ai', providerId, serviceId: 'llm', source: 'byok', modelId: index ? 'model-b' : 'model-a', secretsProfileId: 'default', credentialId: 'fixture', validation: 'valid' }));

/** 使用真实设置动作更新内存快照，不模拟预算归一化或持久化算法。 */
const createSettingsHarness = () => {
  let state = { ...DEFAULT_SETTINGS, capabilityBindingsById: Object.fromEntries(bindings.map(binding => [binding.bindingId, binding])) } as SettingsState;
  const actions = createAiSettingsActions(vi.fn(updater => {
    const patch = typeof updater === 'function' ? updater(state) : updater;
    state = { ...state, ...patch };
  }));
  return { actions, getState: () => state };
};

describe('AI 任务生成预算设置契约', () => {
  it('首次安装和旧设置默认使用 8192，不为继承任务复制预算', () => {
    expect(DEFAULT_SETTINGS.aiDefaultMaxOutputTokens).toBe(8192);
    expect(migrateSettingsSnapshot({}).aiDefaultMaxOutputTokens).toBe(8192);
    expect(migrateSettingsSnapshot({}).aiTaskParameterConfig).toEqual({});
  });

  it('全局默认可修改并持久化，非法修改不覆盖已有值', () => {
    const { actions, getState } = createSettingsHarness();
    actions.setAiDefaultMaxOutputTokens(12000.9);
    expect(getState().aiDefaultMaxOutputTokens).toBe(12000);
    actions.setAiDefaultMaxOutputTokens(Number.NaN);
    actions.setAiDefaultMaxOutputTokens(0);
    actions.setAiDefaultMaxOutputTokens(0.5);
    expect(getState().aiDefaultMaxOutputTokens).toBe(12000);
    expect(partializeSettingsSnapshot(getState()).aiDefaultMaxOutputTokens).toBe(12000);
  });

  it('按 Provider、模型、任务覆盖并恢复继承，不影响其他任务', () => {
    const { actions, getState } = createSettingsHarness();
    actions.setAiTaskParameterOverride(bindings[0].bindingId, 'model-a', 'interview-answer', {
      maxOutputTokens: 2048.9,
    });
    actions.setAiTaskParameterOverride(bindings[1].bindingId, 'model-b', 'review-plan-generation', {
      maxOutputTokens: 4096,
    });
    expect(getState().aiTaskParameterConfig[bindings[0].bindingId]?.['model-a']?.['interview-answer'])
      .toEqual({ maxOutputTokens: 2048 });
    actions.setAiDefaultMaxOutputTokens(16000);
    expect(getState().aiTaskParameterConfig[bindings[0].bindingId]?.['model-a']?.['interview-answer'])
      .toEqual({ maxOutputTokens: 2048 });
    actions.setAiTaskParameterOverride(bindings[0].bindingId, 'model-a', 'interview-answer', null);
    expect(getState().aiTaskParameterConfig[bindings[0].bindingId]).toBeUndefined();
    expect(getState().aiTaskParameterConfig[bindings[1].bindingId]?.['model-b']?.['review-plan-generation'])
      .toEqual({ maxOutputTokens: 4096 });
  });

  it('旧输出预留不作为生成上限，新上限归一化后迁移幂等', () => {
    const migrated = migrateSettingsSnapshot({
      aiDefaultMaxOutputTokens: 9000.8,
      aiTaskParameterConfig: {
        ollama: {
          'model-a': {
            'interview-answer': { reservedOutputTokens: 1024 },
            'review-plan-generation': { maxOutputTokens: 6000.8 },
          },
        },
      },
    });
    expect(migrated.aiDefaultMaxOutputTokens).toBe(9000);
    expect(migrated.aiTaskParameterConfig.ollama?.['model-a']?.['interview-answer']
      ?.maxOutputTokens).toBeUndefined();
    expect(migrated.aiTaskParameterConfig.ollama?.['model-a']?.['review-plan-generation'])
      .toEqual({ maxOutputTokens: 6000 });
    const repeated = migrateSettingsSnapshot(partializeSettingsSnapshot(migrated));
    expect(repeated.aiDefaultMaxOutputTokens).toBe(migrated.aiDefaultMaxOutputTokens);
    expect(repeated.aiTaskParameterConfig).toEqual(migrated.aiTaskParameterConfig);
  });

  it.each([0, -1, 0.5, Number.NaN, Number.POSITIVE_INFINITY, '8192'])
  ('非法持久化默认值 %s 恢复 8192', value => {
    expect(migrateSettingsSnapshot({ aiDefaultMaxOutputTokens: value })
      .aiDefaultMaxOutputTokens).toBe(8192);
  });
});
