/** 中文：生产构建和启动必须交付 worker 与模型，不能仅在源码目录可用。 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import config from '../../electron-builder';
import packageJson from '../../package.json';
describe('Local TTS package entrypoints', () => {
  it('ships local resources outside the application archive and builds the worker', () => {
    expect(config.extraResources).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          from: 'resources/local-tts',
          to: 'local-tts',
        }),
      ])
    );
    expect(readFileSync('electron.vite.config.ts', 'utf8')).toContain(
      "localTtsWorker: resolve('src/main/tts/ttsUtilityEntry.ts')"
    );
    expect(packageJson.scripts.predev).toContain('sync:local-tts-assets');
    expect(packageJson.scripts.prebuild).toContain('sync:local-tts-assets');
  });
});
