// @vitest-environment jsdom
// 复习录音必须把 preload STT 电平桥接到共享遥测真相源。
import {
  __resetSttLevelTelemetryStoreForTests,
  getSttLevelTelemetrySnapshot,
} from 'renderer/shared/runtime/sttTelemetry/sttLevelTelemetryStore';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const runtimeFacade = vi.hoisted(() => ({
  sttFacade: {
    startListening: vi.fn(async () => undefined),
    startListeningWithRoute: vi.fn(async () => undefined),
    stopListening: vi.fn(async () => undefined),
    transcribeBoundAudio: vi.fn(),
    clearWindowNow: vi.fn(async () => undefined),
    previewWindowAudio: vi.fn(async () => undefined),
  },
  sttEvents: {
    onEvent: vi.fn(() => vi.fn()),
  },
}));

const sttRoute = vi.hoisted(() =>
  Object.freeze({
    /** 中文：测试路由属于 STT 能力域。 */
    domain: 'stt' as const,
    /** 中文：复习录音本次固定使用的云端 Provider。 */
    providerId: 'tencent-asr' as const,
    /** 中文：测试选择 BYOK，不进入 Server 计费链。 */
    source: 'byok' as const,
    /** 中文：测试使用的 Provider 模型。 */
    model: 'test-model',
    /** 中文：设置层生成的稳定选择身份。 */
    selectionKey: 'stt:tencent-asr:byok:test-model',
    /** 中文：测试不模拟自动降级。 */
    fallbackReason: null,
  })
);

vi.mock('renderer/application/runtime/factories/runtimeHelpers', () => ({
  createRuntimeInterviewFacade: () => runtimeFacade,
  getSelectedSttRouteSnapshot: () => sttRoute,
  getWindowLogger: () => undefined,
}));

vi.mock('renderer/facade/preload/PreloadReviewPlanFacade', () => ({
  createPreloadReviewPlanFacade: () => ({}),
}));

vi.mock(
  'renderer/application/runtime/bootstrap/interviewReplayRuntime',
  () => ({
    getInterviewReplayRuntime: () => ({
      ai: {},
      service: { getViewState: () => ({ cards: [] }) },
    }),
  })
);

vi.mock('renderer/store/settings/useSettingsStore', () => ({
  useSettingsStore: {
    getState: () => ({
      selectedAudioDeviceId: 'mic-review',
      setSelectedAudioDeviceId: vi.fn(),
    }),
  },
}));

describe('reviewPlanRuntime telemetry', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    __resetSttLevelTelemetryStoreForTests();
  });

  it('复习录音期间发布真实 STT 电平并在停止时释放监听', async () => {
    type LevelPayload = {
      /** 当前归一化输入电平。 */
      level: number;
      /** 当前句窗已捕获秒数。 */
      bufferedSeconds: number;
      /** 当前累计波形。 */
      waveformBins?: number[];
      /** 当前是否检测到语音。 */
      speechActive?: boolean;
    };
    let levelListener: ((payload: LevelPayload) => void) | undefined;
    const stopLevel = vi.fn();
    const onLevel = vi.fn(
      (listener: (payload: LevelPayload) => void) => {
        levelListener = listener;
        return stopLevel;
      }
    );
    Object.defineProperty(window, 'App', {
      configurable: true,
      value: {
        audioDevices: {
          listInputDevices: vi.fn(async () => [
            { deviceId: 'mic-review', label: '复习麦克风' },
          ]),
        },
        stt: { onLevel },
      },
    });
    const { getReviewPlanRuntime } = await import(
      '../bootstrap/reviewPlanRuntime'
    );
    const service = getReviewPlanRuntime().createPracticeSpeechService();

    await service.detect();
    await service.start();
    levelListener?.({
      level: 0.64,
      bufferedSeconds: 3.2,
      waveformBins: [0.1, 0.64],
      speechActive: true,
    });
    await Promise.resolve();

    expect(onLevel).toHaveBeenCalledTimes(1);
    expect(runtimeFacade.sttFacade.startListeningWithRoute).toHaveBeenCalledWith(
      sttRoute,
      { deviceId: 'mic-review' }
    );
    expect(getSttLevelTelemetrySnapshot()).toEqual(
      expect.objectContaining({
        level: 0.64,
        bufferedSeconds: 3.2,
        speechActive: true,
        waveformBins: [0.1, 0.64],
      })
    );

    await service.stop();

    expect(stopLevel).toHaveBeenCalledTimes(1);
  });
});
