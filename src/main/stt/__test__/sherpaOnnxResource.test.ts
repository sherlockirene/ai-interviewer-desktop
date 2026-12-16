import { describe, expect, it } from 'vitest';

import {
  resolveSherpaOnnxResources,
  toSherpaOnnxTarget,
  type SherpaOnnxResourceManifest,
} from '../sherpaOnnxResource';
import { getSttServiceCapability } from 'shared/stt/providerCapabilities';

const manifest: SherpaOnnxResourceManifest = {
  /** 中文：本地 sherpa-onnx Provider 的稳定标识。 */
  providerId: 'local-sherpa-onnx',
  /** 中文：首个内置中文流式模型的稳定服务标识。 */
  serviceId: 'streaming-zipformer-zh-int8',
  /** 中文：测试用的 macOS arm64 资源目标。 */
  target: 'darwin-arm64',
  /** 中文：测试用的本地运行时版本。 */
  runtimeVersion: '1.0.0',
  /** 中文：测试用的模型版本。 */
  modelVersion: '2025-06-30',
  /** 中文：本地运行时入口相对资源根目录的路径。 */
  runtimeRelativePath: 'runtime/sherpa-onnx.node',
  /** 中文：模型目录相对资源根目录的路径。 */
  modelRelativePath: 'models/zipformer-zh-int8',
  /** 中文：运行时和模型文件的相对路径及校验信息。 */
  files: [
    {
      /** 中文：本地运行时文件类别。 */
      kind: 'runtime',
      /** 中文：运行时相对资源根目录的路径。 */
      relativePath: 'runtime/sherpa-onnx.node',
      /** 中文：测试文件的固定摘要。 */
      sha256: 'runtime-sha',
      /** 中文：测试文件的固定字节数。 */
      sizeBytes: 10,
    },
    {
      /** 中文：流式模型文件类别。 */
      kind: 'model',
      /** 中文：模型文件相对资源根目录的路径。 */
      relativePath: 'models/zipformer-zh-int8/tokens.txt',
      /** 中文：测试模型的固定摘要。 */
      sha256: 'model-sha',
      /** 中文：测试模型的固定字节数。 */
      sizeBytes: 20,
    },
  ],
};

describe('sherpa-onnx 本地资源契约', () => {
  it('把 Node 平台和架构转换为稳定的资源目标', () => {
    expect(toSherpaOnnxTarget('darwin', 'arm64')).toBe('darwin-arm64');
    expect(toSherpaOnnxTarget('win32', 'x64')).toBe('win-x64');
  });

  it('拒绝没有对应随包资源的运行目标', () => {
    let error: unknown;
    try {
      toSherpaOnnxTarget('linux', 'x64');
    } catch (caught) {
      error = caught;
    }
    expect(error).toMatchObject({ code: 'local_stt_platform_unsupported' });
  });

  it('解析并校验完整的运行时和模型资源', () => {
    const result = resolveSherpaOnnxResources({
      /** 中文：生产包中 local-stt 资源目录的根路径。 */
      resourcesRoot: '/app/resources/local-stt',
      /** 中文：本次选择的本地模型资源清单。 */
      manifest,
      /** 中文：测试用文件系统探针，不访问真实生产路径。 */
      fileSystem: {
        exists: () => true,
        statSize: path => (path.includes('runtime') ? 10 : 20),
        sha256: path => (path.includes('runtime') ? 'runtime-sha' : 'model-sha'),
      },
    });

    expect(result.runtimePath).toBe(
      '/app/resources/local-stt/runtime/sherpa-onnx.node'
    );
    expect(result.modelPath).toBe(
      '/app/resources/local-stt/models/zipformer-zh-int8'
    );
  });

  it('资源缺失时返回稳定的本地 Provider 错误', () => {
    let error: unknown;
    try {
      resolveSherpaOnnxResources({
        /** 中文：测试用资源目录。 */
        resourcesRoot: '/app/resources/local-stt',
        /** 中文：测试用资源清单。 */
        manifest,
        /** 中文：模拟模型资源不存在。 */
        fileSystem: {
          exists: path => !path.includes('models'),
          statSize: () => 10,
          sha256: () => 'runtime-sha',
        },
      });
    } catch (caught) {
      error = caught;
    }
    expect(error).toMatchObject({ code: 'local_stt_resource_missing' });
  });
});

describe('local-sherpa-onnx STT 能力声明', () => {
  it('声明为本地长占用会话且不进入 Server 计费', () => {
    const capability = getSttServiceCapability(
      'local-sherpa-onnx',
      'streaming-zipformer-zh-int8'
    );

    expect(capability.executionKind).toBe('local_session');
    expect(capability.supportedSources).toEqual(['local']);
    expect(capability.supportedModes).toEqual(['continuous_stream']);
    expect(capability.serverBillingKind).toBeNull();
  });
});

it('持久模型和随包运行库使用不同根目录',()=>{
  const result=resolveSherpaOnnxResources({resourcesRoot:'/user/models',runtimeRoot:'/signed/stt',manifest,fileSystem:{exists:()=>true,statSize:path=>path.includes('runtime')?10:20,sha256:path=>path.includes('runtime')?'runtime-sha':'model-sha'}});
  expect(result.runtimePath).toBe('/signed/stt/runtime/sherpa-onnx.node');
  expect(result.modelPath).toBe('/user/models/models/zipformer-zh-int8');
});
