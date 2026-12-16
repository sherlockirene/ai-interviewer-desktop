/** 中文：构建必须固定 Local 模型来源与平台，不能将未验证归档带入安装包。 */
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
const load = () => import('../sync-local-tts-assets').catch(() => null);
describe('Local TTS asset sync', () => {
  it('starts the real CLI under the project CJS configuration without loading model assets for help', () => {
    const output = execFileSync(
      process.execPath,
      [
        'node_modules/tsx/dist/cli.mjs',
        'scripts/sync-local-tts-assets.ts',
        '--help',
      ],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
    );
    expect(output).toContain('sync:local-tts-assets');
  });
  it('pins runtime/model versions and keeps the complete resource list', async () => {
    const module = await load();
    const files = [
      {
        relativePath: 'models/kokoro/voices.bin',
        sizeBytes: 1,
        sha256: 'a'.repeat(64),
      },
    ];
    expect(module?.createLocalTtsManifest('win-x64', files)).toMatchObject({
      providerId: 'local-kokoro',
      serviceId: 'kokoro-v1_1',
      target: 'win-x64',
      runtimeVersion: '1.13.8',
      modelVersion: 'v1.1-zh-fp32',
      files,
    });
  });
  it('rejects an altered model archive before extraction', async () => {
    const module = await load();
    expect(() =>
      module?.verifyLocalTtsArchive(Buffer.from('tampered'))
    ).toThrow('tts_local_archive_checksum_failed');
  });
});
