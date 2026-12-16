import { describe, expect, it, vi } from 'vitest';

import { createSherpaOnnxIpcRuntime } from '../sherpaOnnxIpcRuntime';

const invoke = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));

vi.mock('electron', () => ({
  ipcRenderer: { invoke },
}));

describe('SherpaOnnxIpcRuntime', () => {
  it('只通过 IPC 传递会话配置和 PCM，不把本地资源路径泄漏到 Preload', async () => {
    const runtime = createSherpaOnnxIpcRuntime();
    const session = await runtime.open({
      /** 中文：IPC 运行时使用公共会话身份隔离主进程模型流。 */
      sessionId: 'session-1',
      /** 中文：IPC 运行时沿用公共采集采样率。 */
      sampleRate: 16_000,
      /** 中文：测试证明资源由主进程解析，不从 Preload 传入。 */
      resources: {
        resourcesRoot: '/not-sent',
        runtimePath: '/not-sent/runtime',
        modelPath: '/not-sent/model',
      },
      /** 中文：本次会话的语言配置快照。 */
      language: 'zh',
    });

    await session.pushPcm(16_000, Float32Array.from([0.1, -0.1]));
    await session.finish();
    await session.close();

    expect(invoke).toHaveBeenNthCalledWith(1, 'stt:sherpa-onnx:start', {
      sessionId: 'session-1',
      sampleRate: 16_000,
      language: 'zh',
    });
    expect(invoke).toHaveBeenNthCalledWith(2, 'stt:sherpa-onnx:send-audio', {
      sessionId: 'session-1',
      sampleRate: 16_000,
      samples: expect.any(Float32Array),
    });
    expect(invoke).toHaveBeenNthCalledWith(
      3,
      'stt:sherpa-onnx:finish',
      'session-1'
    );
    expect(invoke).toHaveBeenNthCalledWith(
      4,
      'stt:sherpa-onnx:close',
      'session-1'
    );
  });
});
