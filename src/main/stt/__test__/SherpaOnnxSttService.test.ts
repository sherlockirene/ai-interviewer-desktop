import { describe, expect, it, vi } from 'vitest';

import { createSherpaOnnxSttService } from '../SherpaOnnxSttService';

const resources = {
  /** 中文：测试用的已校验本地模型资源。 */
  resourcesRoot: '/app/resources/local-stt',
  /** 中文：测试用的运行时入口。 */
  runtimePath: '/app/resources/local-stt/runtime/sherpa-onnx.node',
  /** 中文：测试用的模型目录。 */
  modelPath: '/app/resources/local-stt/models/zipformer-zh-int8',
};

describe('SherpaOnnxSttService', () => {
  it('按 sessionId 建立主进程模型会话并返回识别事件', async () => {
    const session = {
      /** 中文：测试会话接收主进程转发的 PCM。 */
      pushPcm: vi.fn().mockResolvedValue([
        { phase: 'partial' as const, text: '主进程结果' },
      ]),
      /** 中文：测试会话结束时返回最终文本。 */
      finish: vi.fn().mockResolvedValue([
        { phase: 'final' as const, text: '主进程最终结果' },
      ]),
      /** 中文：测试会话释放模型资源。 */
      close: vi.fn().mockResolvedValue(undefined),
    };
    const runtime = {
      /** 中文：测试运行时为每个会话创建独立模型流。 */
      open: vi.fn().mockResolvedValue(session),
    };
    const service = createSherpaOnnxSttService({
      /** 中文：测试注入已校验资源。 */
      resolveResources: () => resources,
      /** 中文：测试注入本地模型运行时。 */
      runtime,
    });

    await service.start({
      /** 中文：第一个模型会话的公共身份。 */
      sessionId: 'session-1',
      /** 中文：公共采集链使用 16k 采样率。 */
      sampleRate: 16_000,
    });
    const partial = await service.sendAudio({
      /** 中文：音频属于第一个模型会话。 */
      sessionId: 'session-1',
      /** 中文：测试 PCM 采样率。 */
      sampleRate: 16_000,
      /** 中文：测试 PCM 样本。 */
      samples: Float32Array.from([0.1, -0.1]),
    });
    const final = await service.finish('session-1');

    expect(runtime.open).toHaveBeenCalledWith(
      expect.objectContaining({ resources, sampleRate: 16_000 })
    );
    expect(session.pushPcm).toHaveBeenCalledWith(
      16_000,
      expect.any(Float32Array)
    );
    expect(partial).toEqual([{ phase: 'partial', text: '主进程结果' }]);
    expect(final).toEqual([{ phase: 'final', text: '主进程最终结果' }]);
    expect(session.close).toHaveBeenCalledTimes(1);
  });

  it('未知或已结束的 sessionId 不会把音频送到其他会话', async () => {
    const service = createSherpaOnnxSttService({
      /** 中文：测试资源解析不应在未知会话请求中触发。 */
      resolveResources: () => resources,
      /** 中文：测试运行时不应被未知会话调用。 */
      runtime: { open: vi.fn() },
    });

    await expect(
      service.sendAudio({
        /** 中文：故意使用未注册的会话身份。 */
        sessionId: 'unknown-session',
        /** 中文：测试采样率。 */
        sampleRate: 16_000,
        /** 中文：测试 PCM 样本。 */
        samples: new Float32Array([0]),
      })
    ).rejects.toMatchObject({ reason: 'stt_not_running' });
  });
});
