import { describe, expect, it, vi } from 'vitest';

import { createPackagedSherpaOnnxSttService } from '../createSherpaOnnxSttService';
import type { SherpaOnnxResourceManifest } from '../sherpaOnnxResource';

const manifest: SherpaOnnxResourceManifest = {
  /** 中文：本地模型 Provider 的稳定身份。 */
  providerId: 'local-sherpa-onnx',
  /** 中文：本地流式中文模型的稳定服务身份。 */
  serviceId: 'streaming-zipformer-zh-int8',
  /** 中文：测试使用的桌面资源目标。 */
  target: 'darwin-arm64',
  /** 中文：随包运行时版本。 */
  runtimeVersion: '1.13.8',
  /** 中文：随包模型版本。 */
  modelVersion: '2025-06-30',
  /** 中文：测试运行时相对资源根目录的入口。 */
  runtimeRelativePath: 'runtime/sherpa-onnx.node',
  /** 中文：测试模型相对资源根目录的目录。 */
  modelRelativePath: 'models/zipformer-zh-int8',
  /** 中文：测试用资源校验项。 */
  files: [
    {
      /** 中文：文件属于运行时资源。 */
      kind: 'runtime',
      /** 中文：运行时文件相对路径。 */
      relativePath: 'runtime/sherpa-onnx.node',
      /** 中文：运行时文件固定摘要。 */
      sha256: 'runtime-sha',
      /** 中文：运行时文件固定字节数。 */
      sizeBytes: 1,
    },
    {
      /** 中文：文件属于模型资源。 */
      kind: 'model',
      /** 中文：模型文件相对路径。 */
      relativePath: 'models/zipformer-zh-int8/tokens.txt',
      /** 中文：模型文件固定摘要。 */
      sha256: 'model-sha',
      /** 中文：模型文件固定字节数。 */
      sizeBytes: 2,
    },
  ],
};

describe('createPackagedSherpaOnnxSttService', () => {
  it('首次 start 才解析资源并加载运行时，不在装配时读取模型', async () => {
    const createOnlineRecognizer = vi.fn(() => {
      const stream = {
        acceptWaveform: vi.fn(),
        inputFinished: vi.fn(),
        free: vi.fn(),
      };
      return {
        createStream: vi.fn(() => stream),
        isReady: vi.fn(() => false),
        decode: vi.fn(),
        getResult: vi.fn(() => ({ text: '' })),
        /** 中文：测试模型端点探针。 */
        isEndpoint: vi.fn(() => false),
        /** 中文：测试模型流重置入口。 */
        reset: vi.fn(),
        free: vi.fn(),
      };
    });
    const fileSystem = {
      /** 中文：测试文件存在性探针。 */
      exists: vi.fn(() => true),
      /** 中文：测试文件大小探针。 */
      statSize: vi.fn((path: string) => (path.includes('runtime') ? 1 : 2)),
      /** 中文：测试摘要探针，用于验证资源校验缓存。 */
      sha256: vi.fn((path: string) =>
        path.includes('runtime') ? 'runtime-sha' : 'model-sha'
      ),
    };
    const service = createPackagedSherpaOnnxSttService({
      /** 中文：测试资源目录；不依赖用户机器的安装路径。 */
      resourcesRoot: '/app/resources/local-stt',
      /** 中文：测试固定资源清单。 */
      manifest,
      /** 中文：测试文件系统探针；只有 start 时才应被读取。 */
      fileSystem,
      /** 中文：测试注入运行时模块，避免真实加载 WASM。 */
      runtimeModule: { createOnlineRecognizer },
    });

    expect(createOnlineRecognizer).not.toHaveBeenCalled();

    await service.start({
      /** 中文：启动本地模型会话的公共身份。 */
      sessionId: 'session-1',
      /** 中文：公共采集链的采样率。 */
      sampleRate: 16_000,
    });

    expect(createOnlineRecognizer).toHaveBeenCalledTimes(1);
    await service.shutdown();
    await service.start({
      /** 中文：第二次启动应复用首次成功的资源校验结果。 */
      sessionId: 'session-2',
      /** 中文：第二次启动沿用公共采集采样率。 */
      sampleRate: 16_000,
    });
    await service.shutdown();
    expect(fileSystem.sha256).toHaveBeenCalledTimes(2);
  });
});
