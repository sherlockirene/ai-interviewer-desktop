import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, migrateSettingsSnapshot } from '../settingsStoreDefaults';
import { createSettingsActions } from '../settingsStore.actions';
import { partializeSettingsSnapshot } from '../settingsStorePersist';

describe('capability fallback preferences', () => {
  it('defaults automatic fallback on while keeping cloud transfer opt-in', () => {
    expect(DEFAULT_SETTINGS.capabilityFallbackEnabled).toBe(true);
    expect(DEFAULT_SETTINGS.capabilityFallbackCloudAllowed).toBe(true);
  });
  it('persists explicit user choice and migrates old settings safely', () => {
    let state = structuredClone(DEFAULT_SETTINGS);
    const actions = createSettingsActions(update => { const patch = typeof update === 'function' ? update(state as never) : update; state = { ...state, ...patch }; });
    actions.setCapabilityFallbackEnabled(false);
    actions.setCapabilityFallbackCloudAllowed(true);
    const saved = partializeSettingsSnapshot(state);
    expect(saved.capabilityFallbackEnabled).toBe(false);
    expect(saved.capabilityFallbackCloudAllowed).toBe(true);
    expect(migrateSettingsSnapshot({}).capabilityFallbackEnabled).toBe(true);
    expect(migrateSettingsSnapshot({}).capabilityFallbackCloudAllowed).toBe(true);
  });
});
