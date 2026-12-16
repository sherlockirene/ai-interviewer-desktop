import { describe, expect, it, vi } from 'vitest';

import { createAiSettingsActions } from '../actions/aiSettingsActions';
import {
  DEFAULT_SETTINGS,
  migrateSettingsSnapshot,
} from '../settingsStoreDefaults';
import { partializeSettingsSnapshot } from '../settingsStorePersist';
import type { SettingsState } from '../settingsStore.types';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';

describe('aiTaskParameterConfig', () => {
  it('treats old settings without resource config as automatic', () => {
    const migrated = migrateSettingsSnapshot({});

    expect(migrated.aiTaskParameterConfig).toEqual({});
  });

  it('normalizes valid resource overrides and drops invalid values', () => {
    const migrated = migrateSettingsSnapshot({
      aiTaskParameterConfig: {
        ollama: {
          'qwen3:8b': {
            'replay-card-review': {
              inputCeilingTokens: 6000.8,
              contextWindowTokens: -1,
              reservedOutputTokens: Number.NaN,
            },
          },
        },
      },
    });

    expect(migrated.aiTaskParameterConfig).toEqual({
      ollama: {
        'qwen3:8b': {
          'replay-card-review': {
            inputCeilingTokens: 6000,
          },
        },
      },
    });
  });

  it('迁移保留输入与窗口，删除旧输出预留', () => {
    const migrated = migrateSettingsSnapshot({
      aiTaskParameterConfig: {
        ollama: {
          'gemma3:4b': {
            'interview-context-job': {
              inputCeilingTokens: 4096,
              contextWindowTokens: 8192,
              reservedOutputTokens: 8192,
            },
          },
        },
      },
    });

    expect(
      migrated.aiTaskParameterConfig.ollama?.['gemma3:4b']?.[
        'interview-context-job'
      ]
    ).toEqual({
      inputCeilingTokens: 4096,
      contextWindowTokens: 8192,
    });
  });

  it('updates and clears one provider-model-task override without touching peers', () => {
    const binding = createCapabilityBinding({ domain: 'ai', providerId: 'ollama', serviceId: 'llm', source: 'byok', modelId: 'qwen3:8b', secretsProfileId: 'default', credentialId: 'fixture', validation: 'valid' });
    let state = {
      ...DEFAULT_SETTINGS,
      capabilityBindingsById: { [binding.bindingId]: binding },
      aiTaskParameterConfig: {
        [binding.bindingId]: {
          'qwen3:8b': {
            'replay-session-review': { inputCeilingTokens: 9000 },
          },
        },
      },
    } as unknown as SettingsState;
    const set = vi.fn(updater => {
      const patch = typeof updater === 'function' ? updater(state) : updater;
      state = { ...state, ...patch };
    });
    const actions = createAiSettingsActions(set);

    actions.setAiTaskParameterOverride(
      binding.bindingId,
      'qwen3:8b',
      'replay-card-review',
      {
        inputCeilingTokens: 6000.9,
        maxOutputTokens: 2000,
      }
    );
    expect(
      state.aiTaskParameterConfig[binding.bindingId]?.['qwen3:8b']?.['replay-card-review']
    ).toEqual({ inputCeilingTokens: 6000, maxOutputTokens: 2000 });
    expect(
      state.aiTaskParameterConfig[binding.bindingId]?.['qwen3:8b']?.['replay-session-review']
    ).toEqual({ inputCeilingTokens: 9000 });

    actions.setAiTaskParameterOverride(
      binding.bindingId,
      'qwen3:8b',
      'replay-card-review',
      null
    );
    expect(
      state.aiTaskParameterConfig[binding.bindingId]?.['qwen3:8b']?.['replay-card-review']
    ).toBeUndefined();
  });

  it('persists the non-sensitive resource config', () => {
    const snapshot = partializeSettingsSnapshot({
      ...DEFAULT_SETTINGS,
      aiTaskParameterConfig: {
        openai: {
          'gpt-4.1-mini': {
            'review-plan-generation': { inputCeilingTokens: 12000 },
          },
        },
      },
    });

    expect(snapshot.aiTaskParameterConfig).toEqual({
      openai: {
        'gpt-4.1-mini': {
          'review-plan-generation': { inputCeilingTokens: 12000 },
        },
      },
    });
  });

  it('迁移并持久化计划诊断与调整任务的独立预算', () => {
    const migrated = migrateSettingsSnapshot({
      aiTaskParameterConfig: {
        ollama: {
          'qwen3:8b': {
            'review-plan-diagnosis': { inputCeilingTokens: 7000 },
            'review-plan-adjustment': { inputCeilingTokens: 6000 },
          },
        },
      },
    });

    const persisted = partializeSettingsSnapshot(migrated);

    expect(persisted.aiTaskParameterConfig).toEqual({
      ollama: {
        'qwen3:8b': {
          'review-plan-diagnosis': { inputCeilingTokens: 7000 },
          'review-plan-adjustment': { inputCeilingTokens: 6000 },
        },
      },
    });
  });
});
