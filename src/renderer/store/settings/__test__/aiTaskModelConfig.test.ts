// Tests for task-scoped formal AI capability selections.
import { describe, expect, it, vi } from 'vitest';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';

describe('Settings - task-scoped AI capability selection', () => {
  it('defaults to no task-specific selection and removes the string-only config', async () => {
    const { DEFAULT_SETTINGS } = await import(
      'renderer/store/settings/settingsStoreDefaults'
    );

    expect(DEFAULT_SETTINGS.capabilitySelectionByTask).toEqual({});
    expect('aiTaskModelConfig' in DEFAULT_SETTINGS).toBe(false);
  });

  it('creates a task binding from the active route, freezing source and credential references', async () => {
    const { createAiSettingsActions } = await import(
      'renderer/store/settings/actions/aiSettingsActions'
    );
    const baseBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'credential-a',
      modelId: 'base-model',
      validation: 'valid',
    });
    const mockSet = vi.fn();
    const actions = createAiSettingsActions(mockSet);

    actions.setAiTaskCapabilityModel(
      'interview-context-resume',
      'task-model'
    );

    const updater = mockSet.mock.calls[0]?.[0] as (
      state: Record<string, unknown>
    ) => Record<string, unknown>;
    const state = updater({
      capabilityBindingsById: { [baseBinding.bindingId]: baseBinding },
      capabilitySelectionByDomain: {
        ai: {
          domain: 'ai',
          bindingId: baseBinding.bindingId,
          modelId: 'base-model',
        },
      },
      capabilitySelectionByTask: {},
      capabilityModelCatalogs: {
        ai: { openai: { byok: ['base-model', 'task-model'] } },
      },
    });
    const nextState = state as unknown as {
      capabilityBindingsById: Record<string, typeof baseBinding>;
      capabilitySelectionByTask: Record<
        string,
        { bindingId: string; modelId?: string }
      >;
    };
    const taskSelection =
      nextState.capabilitySelectionByTask['interview-context-resume'];
    const taskBinding = nextState.capabilityBindingsById[taskSelection.bindingId];

    expect(taskSelection.modelId).toBe('task-model');
    expect(taskBinding).toMatchObject({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'profile-a',
      credentialId: 'credential-a',
      modelId: 'task-model',
    });
  });

  it('clears a task-specific selection when the user chooses inherit', async () => {
    const { createAiSettingsActions } = await import(
      'renderer/store/settings/actions/aiSettingsActions'
    );
    const mockSet = vi.fn();
    const actions = createAiSettingsActions(mockSet);

    actions.setAiTaskCapabilityModel('replay-card-review', null);

    const updater = mockSet.mock.calls[0]?.[0] as (
      state: Record<string, unknown>
    ) => Record<string, unknown>;
    const state = updater({
      capabilitySelectionByTask: {
        'replay-card-review': { domain: 'ai', bindingId: 'task-binding' },
        'replay-session-review': { domain: 'ai', bindingId: 'other-binding' },
      },
    });

    expect(state.capabilitySelectionByTask).toEqual({
      'replay-session-review': { domain: 'ai', bindingId: 'other-binding' },
    });
  });
});
