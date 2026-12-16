import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  clearFocusModeSettings,
  SETTINGS_FILE,
  SETTINGS_KEY,
} from '../clear-focus-mode-settings';

describe('clear-focus-mode-settings script helpers', () => {
  it('removes only focusModeSettings from persisted settings', async () => {
    const dir = await mkdir(join(tmpdir(), `focus-settings-${Date.now()}`), {
      recursive: true,
    });
    const filePath = join(dir, SETTINGS_FILE);
    const persisted = {
      state: {
        language: 'zh-CN',
        overlayOpacity: 91,
        focusModeSettings: {
          overlayOpacity: 72,
          windowBounds: { width: 520, height: 660 },
        },
      },
      version: 0,
    };
    await writeFile(
      filePath,
      JSON.stringify({
        [SETTINGS_KEY]: JSON.stringify(persisted),
      }),
      'utf8'
    );

    await expect(clearFocusModeSettings(filePath)).resolves.toBe(true);

    const nextStore = JSON.parse(await readFile(filePath, 'utf8')) as Record<
      string,
      string
    >;
    const nextPersisted = JSON.parse(nextStore[SETTINGS_KEY]) as typeof persisted;

    expect(nextPersisted.state.focusModeSettings).toBeUndefined();
    expect(nextPersisted.state.language).toBe('zh-CN');
    expect(nextPersisted.state.overlayOpacity).toBe(91);
  });
});
