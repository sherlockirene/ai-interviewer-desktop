import { describe, expect, it, vi } from 'vitest';

import { createSherpaOnnxRuntime } from '../sherpaOnnxRuntime';

const resources = {
  /** 中文：测试用本地资源根目录。 */
  resourcesRoot: '/app/resources/local-stt',
  /** 中文：测试用运行时入口。 */
  runtimePath: '/app/resources/local-stt/runtime/sherpa-onnx.node',
  /** 中文：测试用模型目录。 */
  modelPath: '/app/resources/local-stt/models/zipformer-zh-int8',
};

describe('SherpaOnnxRuntime', () => {
  it('检测到句子端点时立即交付 final，并重置模型流开始下一句', async () => {
    const stream = {
      /** 中文：测试端点识别使用的音频流。 */
      acceptWaveform: vi.fn(),
      /** 中文：测试端点识别结束输入。 */
      inputFinished: vi.fn(),
      /** 中文：测试流释放方法。 */
      free: vi.fn(),
    };
    const recognizer = {
      /** 中文：测试识别器创建独立流。 */
      createStream: vi.fn(() => stream),
      /** 中文：测试没有待解码帧，避免把断言耦合到解码循环。 */
      isReady: vi.fn(() => false),
      /** 中文：测试识别器解码入口。 */
      decode: vi.fn(),
      /** 中文：测试端点前后的累计文本快照。 */
      getResult: vi.fn(() => ({ text: '第一句' })),
      /** 中文：测试 sherpa 已确认当前语句结束。 */
      isEndpoint: vi.fn(() => true),
      /** 中文：测试端点后清空当前模型流状态。 */
      reset: vi.fn(),
      /** 中文：测试识别器释放方法。 */
      free: vi.fn(),
    };
    const runtime = createSherpaOnnxRuntime({
      /** 中文：注入测试运行时模块，不加载真实模型。 */
      module: {
        createOnlineRecognizer: vi.fn(() => recognizer),
      },
    });
    const session = await runtime.open({ resources, sampleRate: 16_000 });

    await expect(
      session.pushPcm(16_000, Float32Array.from([0.1, -0.1]))
    ).resolves.toEqual([{ phase: 'final', text: '第一句' }]);

    expect(recognizer.isEndpoint).toHaveBeenCalledWith(stream);
    expect(recognizer.reset).toHaveBeenCalledWith(stream);
  });

  it('使用随包模型文件创建流式识别器并输出 partial', async () => {
    const stream = {
      /** 中文：测试流记录 PCM 输入。 */
      acceptWaveform: vi.fn(),
      /** 中文：测试流记录结束输入。 */
      inputFinished: vi.fn(),
      /** 中文：测试流释放方法。 */
      free: vi.fn(),
    };
    const recognizer = {
      /** 中文：测试识别器创建一个独立流。 */
      createStream: vi.fn(() => stream),
      /** 中文：测试当前流已经有可解码结果。 */
      isReady: vi.fn(() => false),
      /** 中文：测试识别器解码入口。 */
      decode: vi.fn(),
      /** 中文：测试识别器当前累计文本。 */
      getResult: vi.fn(() => ({ text: '你好' })),
      /** 中文：测试普通增量尚未达到句子端点。 */
      isEndpoint: vi.fn(() => false),
      /** 中文：测试普通增量不触发流重置。 */
      reset: vi.fn(),
      /** 中文：测试识别器释放方法。 */
      free: vi.fn(),
    };
    const createOnlineRecognizer = vi.fn(() => recognizer);
    const runtime = createSherpaOnnxRuntime({
      /** 中文：注入厂商运行时模块，测试不加载真实 WASM。 */
      module: { createOnlineRecognizer },
    });

    const session = await runtime.open({
      /** 中文：测试已经通过资源校验的模型路径。 */
      resources,
      /** 中文：模型使用公共 STT 采样率。 */
      sampleRate: 16_000,
    });
    const events = await session.pushPcm(16_000, Float32Array.from([0.1, -0.1]));

    expect(createOnlineRecognizer).toHaveBeenCalledWith(
      expect.objectContaining({
        featConfig: { sampleRate: 16_000, featureDim: 80 },
        modelConfig: expect.objectContaining({
          transducer: {
            encoder: `${resources.modelPath}/encoder.int8.onnx`,
            decoder: `${resources.modelPath}/decoder.onnx`,
            joiner: `${resources.modelPath}/joiner.int8.onnx`,
          },
          tokens: `${resources.modelPath}/tokens.txt`,
          provider: 'cpu',
        }),
      })
    );
    expect(stream.acceptWaveform).toHaveBeenCalledWith(
      16_000,
      expect.any(Float32Array)
    );
    expect(events).toEqual([{ phase: 'partial', text: '你好' }]);

    await session.close();
    expect(stream.free).toHaveBeenCalledTimes(1);
    expect(recognizer.free).toHaveBeenCalledTimes(1);
  });

  it('结束输入时只返回一次最终文本并释放会话', async () => {
    const stream = {
      /** 中文：测试流结束入口。 */
      acceptWaveform: vi.fn(),
      inputFinished: vi.fn(),
      free: vi.fn(),
    };
    const recognizer = {
      /** 中文：测试识别器创建独立流。 */
      createStream: vi.fn(() => stream),
      /** 中文：测试结束时没有额外待解码结果。 */
      isReady: vi.fn(() => false),
      decode: vi.fn(),
      /** 中文：测试结束时返回累计最终文本。 */
      getResult: vi.fn(() => ({ text: '最终答案' })),
      /** 中文：测试停止前没有额外端点事件。 */
      isEndpoint: vi.fn(() => false),
      /** 中文：测试停止前不触发流重置。 */
      reset: vi.fn(),
      free: vi.fn(),
    };
    const runtime = createSherpaOnnxRuntime({
      /** 中文：注入测试运行时模块。 */
      module: { createOnlineRecognizer: vi.fn(() => recognizer) },
    });
    const session = await runtime.open({ resources, sampleRate: 16_000 });

    await expect(session.finish()).resolves.toEqual([
      { phase: 'final', text: '最终答案' },
    ]);
    await session.close();
    await session.close();

    expect(stream.inputFinished).toHaveBeenCalledTimes(1);
    expect(stream.free).toHaveBeenCalledTimes(1);
    expect(recognizer.free).toHaveBeenCalledTimes(1);
  });
});
