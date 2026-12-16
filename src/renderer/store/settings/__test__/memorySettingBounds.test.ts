import { describe, expect, it } from 'vitest';
import { createMemorySettingsActions } from '../actions/memorySettingsActions';
import {
  DEFAULT_SETTINGS,
  migrateSettingsSnapshot,
} from '../settingsStoreDefaults';

describe('memory setting bounds', () => {
  it('migrates saved memory limits into the supported range', () => {
    const migrated = migrateSettingsSnapshot({
      shortTermMemoryCount: 120,
      longTermMemoryTopK: 80,
    });

    expect(migrated.shortTermMemoryCount).toBe(30);
    expect(migrated.longTermMemoryTopK).toBe(10);
  });

  it('keeps direct setting actions within their supported bounds', () => {
    const updates: unknown[] = [];
    const actions = createMemorySettingsActions(updater => {
      if (typeof updater === 'function') {
        throw new Error('memory limit actions should write normalized values');
      }
      updates.push(updater);
    });

    actions.setShortTermMemoryCount(120);
    actions.setLongTermMemoryTopK(80);

    expect(updates).toEqual([
      { shortTermMemoryCount: 30 },
      { longTermMemoryTopK: 10 },
    ]);
    expect(DEFAULT_SETTINGS.shortTermMemoryCount).toBeLessThanOrEqual(30);
    expect(DEFAULT_SETTINGS.longTermMemoryTopK).toBeLessThanOrEqual(10);
  });

  it('defaults long-term retrieval depth to five excerpts', () => {
    expect(DEFAULT_SETTINGS.longTermMemoryTopK).toBe(5);
  });
});
