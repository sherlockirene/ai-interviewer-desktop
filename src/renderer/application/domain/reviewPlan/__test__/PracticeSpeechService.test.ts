import { registerQuestionSpeechStop } from '../../speech/speechAudioFocus';
// 复习语音服务必须按已选能力路由真实设备与识别生命周期。
import { describe, expect, it, vi } from 'vitest';
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import { PracticeSpeechService } from '../PracticeSpeechService';

const createRoute = (
  /** 中文：本次复习录音启动时冻结的 Provider。 */
  providerId: 'macos' | 'openai' | 'tencent-asr'
): SttCapabilityRoute =>
  Object.freeze({
    /** 中文：测试路由固定属于 STT 能力域。 */
    domain: 'stt' as const,
    /** 中文：设置层解析出的云端 Provider。 */
    providerId,
    /** 中文：测试路由冻结 Provider 下的当前 STT 服务。 */
    serviceId:
      providerId === 'macos' ? 'macos-native' : 'tencent-sentence',
    /** 中文：本地服务使用会话形态，云端测试服务使用单次形态。 */
    executionKind: providerId === 'macos' ? 'local_session' : 'unary',
    /** 中文：练习语音测试固定使用实时设备音频来源。 */
    audioSource: 'audio_device',
    /** 中文：macOS 使用本地来源，云端测试使用 BYOK，不进入 Server 计费。 */
    source: providerId === 'macos' ? ('local' as const) : ('byok' as const),
    /** 中文：本地连续会话和云端句窗服务使用各自模式。 */
    mode: providerId === 'macos' ? 'continuous_stream' : 'sentence_window_commit',
    /** 中文：本次录音使用的 Provider 模型；本地能力没有模型。 */
    model: providerId === 'macos' ? null : 'test-model',
    /** 中文：测试任务的稳定路由选择身份。 */
    selectionKey: `stt:${providerId}:${providerId === 'macos' ? 'local' : 'byok'}:${providerId === 'macos' ? '' : 'test-model'}`,
    /** 中文：测试不模拟设置阶段自动降级。 */
    fallbackReason: null,
  });

describe('PracticeSpeechService', () => {
  it('考试开始录音前同步停止题目朗读', async () => {
    const stop = vi.fn();
    const unregister = registerQuestionSpeechStop(stop);
    const startListening = vi.fn(async () => undefined);
    const service = new PracticeSpeechService({
      getSttRoute: () => createRoute('macos'),
      getSelectedDeviceId: () => 'mic', setSelectedDeviceId: vi.fn(),
      listAudioDevices: async () => [{ deviceId: 'mic', label: 'Mic' }],
      startListening, stopListening: async () => null,
      onEvent: () => vi.fn(), transcribeAudio: vi.fn(), now: () => 1000,
    });
    try {
      await service.detect();
      await service.start();
      expect(stop).toHaveBeenCalledOnce();
      expect(stop.mock.invocationCallOrder[0]).toBeLessThan(
        startListening.mock.invocationCallOrder[0]
      );
    } finally { unregister(); }
  });

  it('连续会话也使用实际 getUserMedia 的设备命名空间', async () => {
    const route = createRoute('macos');
    const listSttDevices = vi.fn(async () => [
      { deviceId: 'core-audio-uid', label: 'Provider 原生设备' },
    ]);
    const listAudioDevices = vi.fn(async () => [
      { deviceId: 'browser-device-id', label: '浏览器设备' },
    ]);
    const setSelectedDeviceId = vi.fn();
    const deps = {
      getSttRoute: vi.fn(() => route),
      getSelectedDeviceId: vi.fn(() => 'browser-device-id'),
      setSelectedDeviceId,
      /** 中文：模拟不应再被业务层消费的 Provider 原生设备 ID。 */
      listSttDevices,
      /** 中文：实际音频来源和 getUserMedia 使用的设备列表。 */
      listAudioDevices,
      startListening: vi.fn(async () => undefined),
      stopListening: vi.fn(async () => null),
      onEvent: vi.fn(() => vi.fn()),
      transcribeAudio: vi.fn(),
      now: vi.fn(() => 1000),
    };

    const state = await new PracticeSpeechService(deps).detect();

    expect(listSttDevices).not.toHaveBeenCalled();
    expect(listAudioDevices).toHaveBeenCalledTimes(1);
    expect(setSelectedDeviceId).not.toHaveBeenCalled();
    expect(state.devices).toEqual([
      { id: 'browser-device-id', label: '浏览器设备', selected: true },
    ]);
  });

  it('复习录音按冻结 Route 的模式运行，不读取 Provider 默认模式', async () => {
    const route = Object.freeze({
      ...createRoute('macos'),
      /** 中文：模拟同一 Provider 下由选择层解析出的句窗服务。 */
      serviceId: 'macos-sentence',
      executionKind: 'unary' as const,
      mode: 'sentence_window_commit' as const,
    });
    const deps = {
      getSttRoute: vi.fn(() => route),
      getSelectedDeviceId: vi.fn(() => 'mic-1'),
      setSelectedDeviceId: vi.fn(),
      listAudioDevices: vi.fn(async () => [{ deviceId: 'mic-1', label: '设备麦克风' }]),
      startListening: vi.fn(async () => undefined),
      stopListening: vi.fn(async () => null),
      onEvent: vi.fn(() => vi.fn()),
      startLocalCapture: vi.fn(),
      stopLocalCapture: vi.fn(),
      transcribeAudio: vi.fn(),
      now: vi.fn(() => 1000),
    };

    const state = await new PracticeSpeechService(deps).detect();

    expect(state.mode).toBe('buffered_submit');
    expect(deps.getSttRoute).toHaveBeenCalledWith({
      /** 中文：复习实时语音优先长连接或本地会话，兼容现有单次窗口。 */
      executionKinds: ['streaming', 'local_session', 'unary'],
    });
    expect(deps.listAudioDevices).toHaveBeenCalledTimes(1);
  });

  it('macOS 连续会话使用浏览器设备并启停持续转写', async () => {
    const route = createRoute('macos');
    let eventListener: ((event: { kind: string; text?: string }) => void) | undefined;
    const onEvent = vi.fn(listener => {
      eventListener = listener;
      return vi.fn();
    });
    const deps = {
      getSttRoute: vi.fn(() => route),
      getSelectedDeviceId: vi.fn(() => 'mic-1'),
      setSelectedDeviceId: vi.fn(),
      listAudioDevices: vi.fn(async () => [
        { deviceId: 'mic-1', label: 'MacBook Pro 麦克风' },
      ]),
      startListening: vi.fn(async () => undefined),
      stopListening: vi.fn(async () => ({
        segmentId: 'segment-live-1',
        storageRef: '/tmp/live-answer.wav',
        durationSec: 18,
        effectiveSpeechSec: 15,
        capturedAt: 1000,
        captureConfig: {},
        audioParty: 'local' as const,
      })),
      onEvent,
      startLocalCapture: vi.fn(),
      stopLocalCapture: vi.fn(),
      transcribeAudio: vi.fn(),
      now: vi.fn(() => 1000),
    };
    const service = new PracticeSpeechService(deps);
    const onText = vi.fn();
    const onTranscript = vi.fn();
    service.subscribeText(onText);
    service.subscribeTranscript(onTranscript);

    const state = await service.detect();
    await service.selectDevice('mic-1');
    await service.start();
    eventListener?.({ kind: 'partial', text: '归一化后的实时' });
    eventListener?.({ kind: 'final', text: '归一化后的实时回答' });
    const stopResult = await service.stop();

    expect(state.mode).toBe('continuous_session');
    expect(state.devices[0]).toMatchObject({ id: 'mic-1', selected: true });
    expect(deps.listAudioDevices).toHaveBeenCalledTimes(1);
    expect(deps.startListening).toHaveBeenCalledWith(route, {
      deviceId: 'mic-1',
    });
    expect(deps.stopListening).toHaveBeenCalledTimes(1);
    expect(deps.setSelectedDeviceId).toHaveBeenCalledWith('mic-1');
    expect(onText).toHaveBeenCalledWith('归一化后的实时回答');
    expect(onText).not.toHaveBeenCalledWith('归一化后的实时');
    expect(onTranscript).toHaveBeenCalledWith({
      kind: 'partial',
      text: '归一化后的实时',
    });
    expect(onTranscript).toHaveBeenCalledWith({
      kind: 'final',
      text: '归一化后的实时回答',
    });
    expect(stopResult.bindings).toEqual([
      expect.objectContaining({
        segmentId: 'segment-live-1',
        storageRef: '/tmp/live-answer.wav',
        providerId: 'macos',
      }),
    ]);
  });

  it('腾讯能力停止录音时立即返回证据，提交时才调用文件转写', async () => {
    const stopTelemetry = vi.fn();
    const initialRoute = createRoute('tencent-asr');
    const changedRoute = createRoute('openai');
    let currentRoute: SttCapabilityRoute = initialRoute;
    const deps = {
      getSelectedDeviceId: vi.fn(() => 'mic-2'),
      setSelectedDeviceId: vi.fn(),
      listAudioDevices: vi.fn(async () => [
        { deviceId: 'mic-2', label: '外接麦克风' },
      ]),
      startListening: vi.fn(async () => undefined),
      stopListening: vi.fn(async () => ({
        segmentId: 'segment-1',
        storageRef: '/tmp/answer.wav',
        durationSec: 12,
        effectiveSpeechSec: 10,
        capturedAt: 1000,
        captureConfig: {},
        audioParty: 'local' as const,
      })),
      onEvent: vi.fn(() => vi.fn()),
      subscribeTelemetry: vi.fn(() => stopTelemetry),
      startLocalCapture: vi.fn(async () => undefined),
      stopLocalCapture: vi.fn(async () => ({
        segmentId: 'segment-1',
        storageRef: '/tmp/answer.wav',
        durationSec: 12,
        effectiveSpeechSec: 10,
        capturedAt: 1000,
        captureConfig: {},
      })),
      transcribeAudio: vi.fn(async () => '这是识别后的回答'),
      getSttRoute: vi.fn(() => currentRoute),
      now: vi.fn(() => 1000),
    };
    const service = new PracticeSpeechService(deps);

    await service.detect();
    await service.start();
    const stopped = await service.stop();

    expect(stopped.bindings).toEqual([
      expect.objectContaining({
        segmentId: 'segment-1',
        storageRef: '/tmp/answer.wav',
        providerId: 'tencent-asr',
      }),
    ]);
    expect(deps.transcribeAudio).not.toHaveBeenCalled();

    // 中文：模拟停止录音后设置切换 Provider；提交既有音频仍沿用初始路由。
    currentRoute = changedRoute;
    const result = await service.submitBuffered();

    expect(deps.startListening).toHaveBeenCalledWith(initialRoute, {
      deviceId: 'mic-2',
    });
    expect(deps.subscribeTelemetry).toHaveBeenCalledTimes(1);
    expect(stopTelemetry).toHaveBeenCalledTimes(1);
    expect(deps.startLocalCapture).not.toHaveBeenCalled();
    expect(deps.stopLocalCapture).not.toHaveBeenCalled();
    expect(deps.transcribeAudio).toHaveBeenCalledWith(
      expect.objectContaining({
        storageRef: '/tmp/answer.wav',
        /** 中文：Provider 与来源统一由停止时冻结的路由承载。 */
        route: initialRoute,
      })
    );
    expect(deps.getSttRoute).toHaveBeenCalledTimes(2);
    expect(result.text).toBe('这是识别后的回答');
    expect(result.bindings).toEqual([
      expect.objectContaining({
        segmentId: 'segment-1',
        transcriptionText: '这是识别后的回答',
      }),
    ]);
  });

  it('连续会话不再依赖 Provider 原生设备枚举', async () => {
    const deps = {
      getSttRoute: vi.fn(() => createRoute('macos')),
      getSelectedDeviceId: vi.fn(() => 'system'),
      setSelectedDeviceId: vi.fn(),
      listAudioDevices: vi.fn(async () => [
        { deviceId: 'browser-mic', label: '系统默认麦克风' },
      ]),
      startListening: vi.fn(),
      stopListening: vi.fn(),
      onEvent: vi.fn(() => vi.fn()),
      startLocalCapture: vi.fn(),
      stopLocalCapture: vi.fn(),
      transcribeAudio: vi.fn(),
      now: vi.fn(() => 1000),
    };

    const state = await new PracticeSpeechService(deps).detect();

    expect(deps.listAudioDevices).toHaveBeenCalledTimes(1);
    expect(state.availability).toBe('available');
    expect(state.devices).toEqual([
      { id: 'browser-mic', label: '系统默认麦克风', selected: true },
    ]);
  });

  it('腾讯能力刷新时只重新读取 Electron 录音设备', async () => {
    const listAudioDevices = vi
      .fn()
      .mockResolvedValueOnce([
        { deviceId: 'mic-old', label: '旧麦克风' },
      ])
      .mockResolvedValueOnce([
        { deviceId: 'mic-new', label: '新麦克风' },
      ]);
    const deps = {
      getSttRoute: vi.fn(() => createRoute('tencent-asr')),
      getSelectedDeviceId: vi.fn(() => 'mic-old'),
      setSelectedDeviceId: vi.fn(),
      listAudioDevices,
      startListening: vi.fn(),
      stopListening: vi.fn(),
      onEvent: vi.fn(() => vi.fn()),
      startLocalCapture: vi.fn(),
      stopLocalCapture: vi.fn(),
      transcribeAudio: vi.fn(),
      now: vi.fn(() => 1000),
    };
    const service = new PracticeSpeechService(deps);

    const first = await service.detect();
    const refreshed = await service.detect();

    expect(first.devices.map(device => device.id)).toEqual(['mic-old']);
    expect(refreshed.devices.map(device => device.id)).toEqual(['mic-new']);
    expect(deps.setSelectedDeviceId).toHaveBeenCalledWith('mic-new');
  });
});
