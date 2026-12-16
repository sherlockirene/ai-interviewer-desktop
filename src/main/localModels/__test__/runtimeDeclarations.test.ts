/** 中文：不同能力的运行库由资源声明决定，不能沿用 STT/TTS 固定分支。 */
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { verifyLocalModelRuntimeResources } from '../verifyRuntimeResources';
it('validates a declared OCR runtime with its own directory and version', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ocr-runtime-'));
  const bytes = Buffer.from('runtime');
  const model = { id: 'local-fixture-ocr', capability: 'ocr' as const, name: 'Fixture',
    version: 'model-v1', sizeBytes: 1, files: [],
    runtime: { directory: 'ocr-fixture', version: '2.0', requiredFiles: ['runtime/entry.js'], targets: ['win-x64'] } };
  const dir = join(root, 'ocr-fixture');
  try {
    await mkdir(join(dir, 'runtime'), { recursive: true });
    await writeFile(join(dir, 'runtime/entry.js'), bytes);
    await writeFile(join(dir, 'manifest.json'), JSON.stringify({ target: 'win-x64', runtimeVersion: '2.0', modelVersion: 'model-v1',
      files: [{ relativePath: 'runtime/entry.js', sizeBytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }] }));
    expect(() => verifyLocalModelRuntimeResources(root, 'win-x64', [model])).not.toThrow();
    expect(() => verifyLocalModelRuntimeResources(root, 'darwin-arm64', [model])).toThrow('local_model_platform_unsupported');
    await writeFile(join(dir, 'manifest.json'), JSON.stringify({ target: 'win-x64', runtimeVersion: 'old', modelVersion: 'model-v1', files: [] }));
    expect(() => verifyLocalModelRuntimeResources(root, 'win-x64', [model])).toThrow('local_model_package_version_invalid');
  } finally { await rm(root, { recursive: true, force: true }); }
});
