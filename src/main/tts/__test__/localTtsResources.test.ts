/** 中文：随包模型和运行时不完整时拒绝启动，测试只使用内存文件系统。 */
import { describe, expect, it, vi } from 'vitest';
const load = () => import('../localTtsResources').catch(() => null);
const hash = 'a'.repeat(64);
const paths = [
  'runtime/sherpa-onnx.js',
  'runtime/sherpa-onnx.node',
  'models/kokoro/model.onnx',
  'models/kokoro/voices.bin',
  'models/kokoro/tokens.txt',
  'models/kokoro/lexicon-zh.txt',
  'models/kokoro/lexicon-us-en.txt',
  'models/kokoro/date-zh.fst',
  'models/kokoro/number-zh.fst',
  'models/kokoro/phone-zh.fst',
  'models/kokoro/dict/pos_dict/char_state_tab.utf8',
  'models/kokoro/espeak-ng-data/phontab',
];
const manifest = {
  providerId: 'local-kokoro',
  serviceId: 'kokoro-v1_1',
  target: 'darwin-arm64',
  runtimeVersion: '1.13.8',
  modelVersion: 'v1.1-zh-fp32',
  files: paths.map(relativePath => ({
    relativePath,
    sha256: hash,
    sizeBytes: 1,
  })),
};
const fs = { exists: () => true, size: () => 1, hash: () => hash };

describe('Local TTS resources', () => {
  it('probes presence and version without hashing model bytes on the main thread', async () => {
    const module = await load();
    const hash = vi.fn(() => {
      throw new Error('must not hash');
    });
    expect(
      module?.probeLocalTtsResources({
        resourcesRoot: '/resources/local-tts',
        target: 'darwin-arm64',
        manifest,
        fileSystem: { ...fs, hash },
      })
    ).toEqual({ ready: true });
    expect(hash).not.toHaveBeenCalled();
    expect(
      module?.probeLocalTtsResources({
        resourcesRoot: '/resources/local-tts',
        target: 'darwin-arm64',
        manifest,
        fileSystem: { ...fs, exists: () => false },
      })
    ).toMatchObject({ ready: false });
  });
  it('resolves fixed packaged paths only after validating platform and every checksum', async () => {
    const module = await load();
    const result = module?.resolveLocalTtsResources({
      resourcesRoot: '/resources/local-tts',
      target: 'darwin-arm64',
      manifest,
      fileSystem: fs,
    });
    expect(result).toMatchObject({
      runtimePath: '/resources/local-tts/runtime/sherpa-onnx.js',
      modelPath: '/resources/local-tts/models/kokoro',
    });
  });
  it('rejects missing, changed, unlisted and escaping resources before loading a model', async () => {
    const module = await load();
    const resolve = (extra: object) =>
      module?.resolveLocalTtsResources({
        resourcesRoot: '/resources/local-tts',
        target: 'darwin-arm64',
        manifest,
        fileSystem: fs,
        ...extra,
      });
    for (const extra of [
      { target: 'win-x64' },
      { manifest: { ...manifest, files: [] } },
      { fileSystem: { ...fs, exists: () => false } },
      { fileSystem: { ...fs, hash: () => 'b'.repeat(64) } },
      {
        manifest: {
          ...manifest,
          files: [
            ...manifest.files,
            { relativePath: '../escape', sha256: hash, sizeBytes: 1 },
          ],
        },
      },
    ]) {
      expect(() => resolve(extra)).toThrow();
    }
  });
});

it('模型从持久目录加载，运行库始终从签名安装包加载', async () => {
  const module=await load();
  const visited:string[]=[];
  const result=module?.resolveLocalTtsResources({resourcesRoot:'/user/models',runtimeRoot:'/signed/tts',target:'darwin-arm64',manifest,fileSystem:{...fs,exists:path=>{visited.push(path);return true;}}});
  expect(result).toMatchObject({runtimePath:'/signed/tts/runtime/sherpa-onnx.js',modelPath:'/user/models/models/kokoro'});
  expect(visited.filter(path=>path.includes('/runtime/')).every(path=>path.startsWith('/signed/tts/'))).toBe(true);
});
