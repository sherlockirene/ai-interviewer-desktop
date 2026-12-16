import { describe, expect, it } from 'vitest';

import {
  createLocalSttManifest,
  toLocalSttTarget,
} from '../sync-local-stt-assets.mjs';

describe('local STT 资源同步契约', () => {
  it('生成包含运行时、模型版本和文件校验信息的 manifest', () => {
    const manifest = createLocalSttManifest({
      /** 中文：测试目标平台。 */
      target: 'darwin-arm64',
      /** 中文：测试运行时版本。 */
      runtimeVersion: '1.13.8',
      /** 中文：测试模型版本。 */
      modelVersion: '2025-06-30',
      /** 中文：测试运行时文件及其摘要。 */
      runtimeFiles: [
        {
          relativePath: 'runtime/index.js',
          sha256: 'runtime-sha',
          sizeBytes: 10,
        },
      ],
      /** 中文：测试模型文件及其摘要。 */
      modelFiles: [
        {
          relativePath: 'models/zipformer-zh-int8/tokens.txt',
          sha256: 'model-sha',
          sizeBytes: 20,
        },
      ],
    });

    expect(manifest.runtimeRelativePath).toBe('runtime/index.js');
    expect(manifest.modelRelativePath).toBe('models/zipformer-zh-int8');
    expect(manifest.files).toEqual([
      {
        kind: 'runtime',
        relativePath: 'runtime/index.js',
        sha256: 'runtime-sha',
        sizeBytes: 10,
      },
      {
        kind: 'model',
        relativePath: 'models/zipformer-zh-int8/tokens.txt',
        sha256: 'model-sha',
        sizeBytes: 20,
      },
    ]);
  });

  it('只把已支持的桌面平台映射为本地模型资源目标', () => {
    expect(toLocalSttTarget('darwin', 'arm64')).toBe('darwin-arm64');
    expect(toLocalSttTarget('win32', 'x64')).toBe('win-x64');
    expect(() => toLocalSttTarget('linux', 'x64')).toThrow(
      'Unsupported local STT target'
    );
  });
});
