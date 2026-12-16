import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createMockLogger } from 'lib/logger/__mocks__/mockLogger';
import { STT_IPC_CHANNELS } from 'shared/stt/ipc';
import type { SttAudioInput, SttSessionEventContext } from 'shared/stt/types';
import type { SttEventHandlers } from '../macSpeech/types';

const mocks = vi.hoisted(() => ({
  send: vi.fn(),
  handle: vi.fn(),
  handlers: null as SttEventHandlers | null,
  service: null as {
    sendAudio: ReturnType<typeof vi.fn>;
    transcribeFile: ReturnType<typeof vi.fn>;
    cancelFileTranscription: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    cancel: ReturnType<typeof vi.fn>;
  } | null,
}));

const sessionContext: SttSessionEventContext = Object.freeze({
  /** 中文：原生事件所属的 Renderer 会话代次。 */
  sessionGeneration: 1,
  /** 中文：原生事件所属的并发隔离作用域。 */
  scopeKey: 'interview-session-1',
  /** 中文：原生事件所属的跨进程会话身份。 */
  sessionId: 'stt-session-1',
});

vi.mock('electron', () => ({
  BrowserWindow: {
    getAllWindows: () => [{ webContents: { send: mocks.send } }],
  },
  ipcMain: { handle: mocks.handle },
}));

vi.mock('../MacSpeechSttService', () => ({
  MacSpeechSttService: class {
    constructor(handlers: SttEventHandlers) {
      mocks.handlers = handlers;
      mocks.service = this;
    }
    start = vi.fn();
    sendAudio = vi.fn().mockResolvedValue(undefined);
    transcribeFile = vi.fn().mockResolvedValue({
      requestId: 'file-request-1',
      text: '完整文件结果',
    });
    cancelFileTranscription = vi.fn();
    stop = vi.fn().mockResolvedValue(undefined);
    cancel = vi.fn().mockResolvedValue(undefined);
    shutdown = vi.fn();
    updateConfig = vi.fn();
    listInputDevices = vi.fn();
    getAuthorizationStatus = vi.fn();
    requestAuthorization = vi.fn();
  },
}));

import { registerMacSpeechSttIpc } from '../registerMacSpeechSttIpc';

const originalDiagnostic = process.env.MACOS_STT_DIAGNOSTIC;

describe('registerMacSpeechSttIpc', () => {
  beforeEach(() => {
    delete process.env.MACOS_STT_DIAGNOSTIC;
    mocks.send.mockReset();
    mocks.handle.mockReset();
    mocks.handlers = null;
    mocks.service = null;
  });

  afterEach(() => {
    if (originalDiagnostic === undefined) {
      delete process.env.MACOS_STT_DIAGNOSTIC;
    } else {
      process.env.MACOS_STT_DIAGNOSTIC = originalDiagnostic;
    }
  });

  it('forwards structured transcript events through one macOS channel', () => {
    registerMacSpeechSttIpc(createMockLogger());
    const transcript = {
      sessionId: 'session-1',
      segmentId: 2,
      revision: 3,
      kind: 'partial' as const,
      text: '改写',
    };

    mocks.handlers?.onPartial({
      /** 中文：原生 Speech 的分段事件。 */
      event: transcript,
      /** 中文：公共 STT 会话身份。 */
      context: sessionContext,
    });

    expect(mocks.send).toHaveBeenCalledWith(
      STT_IPC_CHANNELS.macosTranscript,
      {
        event: transcript,
        context: sessionContext,
      }
    );
  });

  it('只通过 stop IPC 结束原生识别，音频证据不再由 Provider 返回', async () => {
    registerMacSpeechSttIpc(createMockLogger());
    const finalizeHandler = mocks.handle.mock.calls.find(
      call => call[0] === 'stt:finalize-remote-audio'
    )?.[1];
    const stopHandler = mocks.handle.mock.calls.find(
      call => call[0] === STT_IPC_CHANNELS.stop
    )?.[1];

    expect(finalizeHandler).toBeUndefined();
    expect(stopHandler).toBeTypeOf('function');
    await expect(stopHandler()).resolves.toBeUndefined();
  });

  it('把统一音频片段通过 IPC 交给 macOS Speech 服务', async () => {
    const logger = createMockLogger();
    registerMacSpeechSttIpc(logger);
    const sendAudioHandler = mocks.handle.mock.calls.find(
      call => call[0] === STT_IPC_CHANNELS.sendAudio
    )?.[1];
    const audio: SttAudioInput = {
      /** 中文：测试公共来源交给 Main 的 WAV 音频片段。 */
      audio: Uint8Array.from([1, 2, 3]),
      /** 中文：测试公共音频格式。 */
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      /** 中文：测试公共来源标记。 */
      mimeType: 'audio/wav',
      source: 'device',
    };

    expect(sendAudioHandler).toBeTypeOf('function');
    await sendAudioHandler(undefined, audio);

    expect(mocks.service?.sendAudio).toHaveBeenCalledWith(audio);
    expect(logger.debug).not.toHaveBeenCalledWith(
      '[stt:macos] ipc send-audio',
      expect.any(Object)
    );
  });

  it('把保存音频文件协议和取消动作通过独立 IPC 交给 macOS 服务', async () => {
    registerMacSpeechSttIpc(createMockLogger());
    const transcribeHandler = mocks.handle.mock.calls.find(
      call => call[0] === STT_IPC_CHANNELS.transcribeFile
    )?.[1];
    const cancelHandler = mocks.handle.mock.calls.find(
      call => call[0] === STT_IPC_CHANNELS.cancelFileTranscription
    )?.[1];
    const request = {
      /** 中文：保存音频 IPC 使用稳定请求 ID。 */
      requestId: 'file-request-1',
      /** 中文：保存音频 IPC 使用已关闭 WAV 路径。 */
      storageRef: '/recordings/answer.wav',
      /** 中文：保存音频 IPC 使用任务冻结语言。 */
      language: 'zh-CN',
    };

    await expect(transcribeHandler(undefined, request)).resolves.toEqual({
      requestId: request.requestId,
      text: '完整文件结果',
    });
    cancelHandler(undefined, request.requestId);

    expect(mocks.service?.transcribeFile).toHaveBeenCalledWith(request);
    expect(mocks.service?.cancelFileTranscription).toHaveBeenCalledWith(
      request.requestId
    );
  });

  it('仅在显式 macOS STT 诊断模式下记录音频分片', async () => {
    process.env.MACOS_STT_DIAGNOSTIC = '1';
    const logger = createMockLogger();
    registerMacSpeechSttIpc(logger);
    const sendAudioHandler = mocks.handle.mock.calls.find(
      call => call[0] === STT_IPC_CHANNELS.sendAudio
    )?.[1];
    const audio: SttAudioInput = {
      /** 中文：测试诊断模式下的一片统一 WAV 音频。 */
      audio: Uint8Array.from([1, 2, 3]),
      /** 中文：测试统一音频格式。 */
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      /** 中文：测试设备来源。 */
      mimeType: 'audio/wav',
      source: 'device',
    };

    await sendAudioHandler(undefined, audio);

    expect(logger.debug).toHaveBeenCalledWith(
      '[stt:macos] ipc send-audio',
      expect.objectContaining({ byteLength: 3 })
    );
  });

});
