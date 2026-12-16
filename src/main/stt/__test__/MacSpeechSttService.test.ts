// MacSpeechSttService 对单一进程内原生 binding 的协调测试。
import { describe, expect, it, vi } from 'vitest';

import { createMockLogger } from 'lib/logger/__mocks__/mockLogger';
import type {
  MacosSttAuthorizationStatus,
  SttListenConfig,
  SttSessionEventContext,
} from 'shared/stt/types';
import { MacSpeechSttService } from '../MacSpeechSttService';
import type { MacSpeechNativeBinding } from '../macSpeech/nativeTypes';

vi.mock('electron', () => ({
  app: {
    getAppPath: () => '/repo',
    getPath: () => '/user-data',
  },
  shell: { openExternal: vi.fn().mockResolvedValue(undefined) },
}));

const granted = {
  microphone: 'authorized' as const,
  speech: 'authorized' as const,
  micGranted: true,
  speechGranted: true,
};

const sessionContext: SttSessionEventContext = Object.freeze({
  /** 中文：原生事件所属的 Renderer 会话代次。 */
  sessionGeneration: 1,
  /** 中文：原生事件所属的并发隔离作用域。 */
  scopeKey: 'interview-session-1',
  /** 中文：原生事件所属的跨进程会话身份。 */
  sessionId: 'stt-session-1',
});

const startService = async (
  /** 中文：需要启动的原生 Speech 服务。 */
  service: MacSpeechSttService,
  /** 中文：本次会话的原生 Speech 配置。 */
  config?: SttListenConfig
) => {
  await service.start({ context: sessionContext, config });
};

const createBinding = (
  /** 中文：测试原生 binding 返回的固定权限状态。 */
  authorizationStatus: MacosSttAuthorizationStatus = granted
): MacSpeechNativeBinding => ({
  getAuthorizationStatus: vi.fn().mockResolvedValue(authorizationStatus),
  requestAuthorization: vi.fn().mockResolvedValue(granted),
  listInputDevices: vi.fn().mockResolvedValue([]),
  start: vi.fn().mockResolvedValue(undefined),
  /** 中文：统一音频片段进入原生 Speech 的测试端口。 */
  sendAudio: vi.fn().mockResolvedValue(undefined),
  updateConfig: vi.fn(),
  rotateTranscriptSegmentAtSend: vi.fn().mockReturnValue(null),
  /** 中文：macOS 保存音频使用原生 URL 文件协议。 */
  transcribeFile: vi.fn().mockResolvedValue({
    requestId: 'file-request-1',
    text: '文件结果',
  }),
  /** 中文：保存音频取消按请求 ID下传。 */
  cancelFileTranscription: vi.fn(),
  stop: vi.fn().mockResolvedValue(undefined),
  cancel: vi.fn().mockResolvedValue(undefined),
  shutdown: vi.fn().mockResolvedValue(undefined),
});

const createService = (
  /** 中文：测试服务启动时读取的原生权限快照。 */
  authorizationStatus: MacosSttAuthorizationStatus = granted
) => {
  const binding = createBinding(authorizationStatus);
  const handlers = {
    logger: createMockLogger(),
    onPartial: vi.fn(),
    onFinal: vi.fn(),
    onError: vi.fn(),
  };
  return {
    binding,
    handlers,
    service: new MacSpeechSttService(handlers, binding),
  };
};

describe('MacSpeechSttService', () => {
  it('没有冻结音频来源时拒绝启动，不回退到原生采集', async () => {
    const { binding, service } = createService();

    await expect(
      startService(service, { language: 'zh-CN' })
    ).rejects.toMatchObject({
      /** 中文：缺少公共来源时属于内部路由契约错误。 */
      code: 'provider_not_configured',
      /** 中文：macOS Speech 不再自行创建第二条音频采集路径。 */
      reason: 'stt_audio_source_required',
    });

    expect(binding.start).not.toHaveBeenCalled();
  });

  it('不重复探测权限并只启动原生 runtime 一次', async () => {
    const { binding, service } = createService();

    await startService(service, {
      /** 中文：公共麦克风来源由 Preload Source 提供音频。 */
      audioSource: 'microphone',
      language: 'zh-CN',
      autoCommitSilenceMs: 900,
    });
    await startService(service);

    expect(binding.getAuthorizationStatus).not.toHaveBeenCalled();
    expect(binding.start).toHaveBeenCalledTimes(1);
  });

  it('显式音频来源启动时让原生 Speech 进入外部音频输入模式', async () => {
    const { binding, service } = createService();

    await startService(service, {
      /** 中文：系统音频来源不应把历史设备标识传进 Speech Provider。 */
      audioSource: 'system_audio',
      /** 中文：模拟旧配置中仍残留的虚拟设备标识。 */
      deviceId: 'legacy-device-id',
    });

    expect(binding.start).toHaveBeenCalledWith(
      expect.objectContaining({
        /** 中文：系统音频由公共来源采集，原生 Provider 不得再次创建采集器。 */
        inputMode: 'external_audio',
      }),
      expect.anything()
    );
    expect(binding.start).toHaveBeenCalledWith(
      expect.not.objectContaining({
        /** 中文：外部来源的设备选择由 Source 负责，不能泄漏到 Provider。 */
        deviceId: expect.anything(),
      }),
      expect.anything()
    );
  });

  it('不把产品级回放目录交给 macOS 原生 Provider', async () => {
    const { binding, service } = createService();

    await startService(service, { audioSource: 'microphone' });

    expect(binding.start).toHaveBeenCalledWith(
      expect.not.objectContaining({ replayDirectory: expect.anything() }),
      expect.anything()
    );
  });

  it('停止 macOS Provider 时不返回产品级音频保存结果', async () => {
    const { service } = createService();

    await startService(service, { audioSource: 'microphone' });

    await expect(service.stop()).resolves.toBeUndefined();
  });

  it('空闲时把保存音频交给原生 URL 文件识别协议', async () => {
    const { binding, service } = createService();
    const request = {
      /** 中文：文件识别测试使用稳定保存音频请求 ID。 */
      requestId: 'file-request-1',
      /** 中文：文件识别测试使用已关闭 WAV 的绝对路径。 */
      storageRef: '/recordings/answer.wav',
      /** 中文：文件识别测试沿用冻结语言配置。 */
      language: 'zh-CN',
    };

    await expect(service.transcribeFile(request)).resolves.toEqual({
      requestId: request.requestId,
      text: '文件结果',
    });
    expect(binding.transcribeFile).toHaveBeenCalledWith(request);
  });

  it('实时 Speech 会话运行时不启动第二个原生文件识别任务', async () => {
    const { binding, service } = createService();
    await startService(service, { audioSource: 'microphone' });

    await expect(
      service.transcribeFile({
        /** 中文：验证实时会话与保存音频请求不能共享同一个原生运行时。 */
        requestId: 'file-request-while-live',
        storageRef: '/recordings/answer.wav',
      })
    ).rejects.toMatchObject({
      code: 'conflict',
      reason: 'stt_not_idle',
    });
    expect(binding.transcribeFile).not.toHaveBeenCalled();
  });

  it('按稳定请求 ID把保存音频取消动作下传到原生文件协议', () => {
    const { binding, service } = createService();

    service.cancelFileTranscription('file-request-1');

    expect(binding.cancelFileTranscription).toHaveBeenCalledWith(
      'file-request-1'
    );
  });

  it('外部系统音频只要求 Speech 权限，不要求原生麦克风权限', async () => {
    const { binding, service } = createService({
      /** 中文：公共系统音频来源不使用原生麦克风采集。 */
      microphone: 'denied',
      /** 中文：macOS Speech Provider 本身仍需要语音识别权限。 */
      speech: 'authorized',
      /** 中文：模拟系统音频来源已经由公共采集端负责输入。 */
      micGranted: false,
      /** 中文：模拟 Speech 识别权限已经授权。 */
      speechGranted: true,
    });

    await startService(service, { audioSource: 'system_audio' });

    expect(binding.start).toHaveBeenCalledWith(
      expect.objectContaining({ inputMode: 'external_audio' }),
      expect.anything()
    );
  });

  it('forwards native events through the existing handlers', async () => {
    const { binding, handlers, service } = createService();
    await startService(service, { audioSource: 'microphone' });
    const nativeHandlers = vi.mocked(binding.start).mock.calls[0][1];

    const partial = {
      sessionId: 'session-1',
      segmentId: 1,
      revision: 1,
      kind: 'partial' as const,
      text: '部分',
    };
    const final = {
      sessionId: 'session-1',
      segmentId: 1,
      revision: 2,
      kind: 'final' as const,
      text: '完成',
    };
    nativeHandlers.onPartial(partial);
    nativeHandlers.onFinal(final);
    nativeHandlers.onError({ code: 'retryable', reason: 'speech_runtime_error' });

    expect(handlers.onPartial).toHaveBeenCalledWith({
      /** 中文：原生 Speech 的分段事件。 */
      event: partial,
      /** 中文：公共 STT 会话身份。 */
      context: sessionContext,
    });
    expect(handlers.onFinal).toHaveBeenCalledWith({
      /** 中文：原生 Speech 的分段事件。 */
      event: final,
      /** 中文：公共 STT 会话身份。 */
      context: sessionContext,
    });
    expect(handlers.onError).toHaveBeenCalledWith({
      /** 中文：原生 Speech 归一化后的错误。 */
      error: {
        code: 'retryable',
        reason: 'speech_runtime_error',
      },
      /** 中文：错误所属的公共 STT 会话身份。 */
      context: sessionContext,
    });
  });

  it('uses the native explicit authorization method', async () => {
    const { binding, service } = createService();

    await expect(service.requestAuthorization()).resolves.toEqual(granted);
    expect(binding.requestAuthorization).toHaveBeenCalledTimes(1);
  });

  it('forwards only mutable silence configuration while running', async () => {
    const { binding, service } = createService();
    await startService(service, { audioSource: 'microphone' });

    await service.updateConfig({
      language: 'en-US',
      autoCommitSilenceMs: 700,
    });

    expect(binding.updateConfig).toHaveBeenCalledWith({
      autoCommitSilenceMs: 700,
    });
  });

  it('keeps stop and shutdown idempotent', async () => {
    const { binding, service } = createService();
    await startService(service, { audioSource: 'microphone' });

    await service.stop();
    await service.stop();
    await service.shutdown();
    await service.shutdown();

    expect(binding.stop).toHaveBeenCalledTimes(1);
    expect(binding.shutdown).toHaveBeenCalledTimes(1);
  });

  it('captures the current native transcript boundary without stopping Speech', async () => {
    const { binding, service } = createService();
    const boundary = {
      /** 中文：原生 Speech 会话的稳定身份。 */
      sessionId: 'stt-session-1',
      /** 中文：当前原生已创建的最高识别分段编号。 */
      segmentId: 2,
    };
    vi.mocked(binding.rotateTranscriptSegmentAtSend!).mockReturnValue(boundary);
    await startService(service, { audioSource: 'microphone' });

    expect(service.rotateTranscriptSegmentAtSend()).toEqual(boundary);
    expect(binding.rotateTranscriptSegmentAtSend).toHaveBeenCalledTimes(1);
    expect(binding.stop).not.toHaveBeenCalled();
  });

});
