import { afterEach, beforeEach, vi } from 'vitest';
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import { createSttBatchController as createProductionSttBatchController } from '../../controller/batchController';
import { testSttProviderRegistry } from 'preload/ai/request/__test__/testkit/sttProviderRegistry.testkit';
import type { SttServiceResolver } from '../../../../../ai/request/stt/sttProviderRegistry';

/** 中文：控制器单元测试显式注入的运行时 Registry，模拟生产装配根的依赖。 */
type TestBatchControllerOptions = Omit<
  Parameters<typeof createProductionSttBatchController>[0],
  'registry'
> & {
  /** 中文：单个测试需要验证自定义 Registry 时可覆盖默认测试 fixture。 */
  registry?: SttServiceResolver;
};

/** 中文：测试专用构造器显式注入 Registry，生产构造器本身不再提供默认值。 */
export const createTestSttBatchController = (
  /** 中文：控制器测试的业务依赖和可选 Registry fixture。 */
  options: TestBatchControllerOptions
) =>
  createProductionSttBatchController({
    ...options,
    /** 中文：没有特殊 fixture 时也通过测试装配根显式传入 Registry。 */
    registry: options.registry ?? testSttProviderRegistry,
  });

const hoistedMocks = vi.hoisted(() => ({
  startPartialTimerMock: vi.fn(),
  clearPartialTimerMock: vi.fn(),
  /** 中文：保存调度器构造参数，验证会话作用域是否由控制器冻结。 */
  schedulerDepsRef: { current: null as Record<string, unknown> | null },
  runFinalTranscriptionMock: vi.fn().mockResolvedValue(undefined),
  runCommitTranscriptionMock: vi.fn().mockResolvedValue(undefined),
  cancelRequestsMock: vi.fn(),
  cloudSnapshotRef: { current: null as any },
  cloudTrackFactoryMock: vi.fn(),
  cloudTrackInstanceMock: {
    appendSegment: vi.fn(),
    replaceRange: vi.fn(),
    dropRange: vi.fn(),
    getSnapshot: vi.fn(() => null as any),
    getTailPcm: vi.fn(() => new Int16Array()),
    getBufferedSeconds: vi.fn(() => 0),
    getStats: vi.fn(() => ({ segmentCount: 0, totalSamples: 0 })),
    reset: vi.fn(),
  },
  refineAnalyzerFactoryMock: vi.fn(),
  refineAnalyzerInstanceMock: {
    analyze: vi.fn(async (task: unknown) => ({
      kind: 'replace' as const,
      startMs: (task as { startMs: number }).startMs,
      endMs: (task as { endMs: number }).endMs,
      samples: (task as { samples: Int16Array }).samples,
    })),
  },
  refineQueueFactoryMock: vi.fn(),
  refineQueueInstanceMock: {
    enqueue: vi.fn(),
    drain: vi.fn().mockResolvedValue(undefined),
    clear: vi.fn(),
    getStats: vi.fn(() => ({
      pending: 0,
      processed: 0,
      dropped: 0,
      failed: 0,
      timeouts: 0,
    })),
  },
  // Shared runtimeState ref so mock applyPatch can update stablePrefixEndMs
  runtimeStateRef: { current: { stablePrefixEndMs: 0 } as { stablePrefixEndMs: number } },
  vadStateMachineFactoryMock: vi.fn(),
  vadStateMachineInstanceMock: {
    process: vi.fn(() => []),
    flush: vi.fn(() => []),
    updateConfig: vi.fn(),
    reset: vi.fn(),
    snapshot: vi.fn(() => ({ mode: 'idle' })),
  },
}));

export const startPartialTimerMock = hoistedMocks.startPartialTimerMock;
export const clearPartialTimerMock = hoistedMocks.clearPartialTimerMock;
export const schedulerDepsRef = hoistedMocks.schedulerDepsRef;
export const runFinalTranscriptionMock = hoistedMocks.runFinalTranscriptionMock;
export const runCommitTranscriptionMock = hoistedMocks.runCommitTranscriptionMock;
export const cancelRequestsMock = hoistedMocks.cancelRequestsMock;
export const cloudSnapshotRef = hoistedMocks.cloudSnapshotRef;
export const cloudTrackFactoryMock = hoistedMocks.cloudTrackFactoryMock;
export const cloudTrackInstanceMock = hoistedMocks.cloudTrackInstanceMock;
export const refineAnalyzerFactoryMock = hoistedMocks.refineAnalyzerFactoryMock;
export const refineAnalyzerInstanceMock = hoistedMocks.refineAnalyzerInstanceMock;
export const refineQueueFactoryMock = hoistedMocks.refineQueueFactoryMock;
export const refineQueueInstanceMock = hoistedMocks.refineQueueInstanceMock;
export const vadStateMachineFactoryMock = hoistedMocks.vadStateMachineFactoryMock;
export const vadStateMachineInstanceMock = hoistedMocks.vadStateMachineInstanceMock;

vi.mock('../../infra/scheduler', () => ({
  SttBatchScheduler: vi
    .fn()
    .mockImplementation((deps: Record<string, unknown>) => {
      schedulerDepsRef.current = deps;
      return {
        startPartialTimer: startPartialTimerMock,
        clearPartialTimer: clearPartialTimerMock,
        runFinalTranscription: runFinalTranscriptionMock,
        runCommitTranscription: runCommitTranscriptionMock,
        cancelRequests: cancelRequestsMock,
      };
    }),
}));

vi.mock('../../../../runtime/online/cloudTrack', () => ({
  createSttOnlineCloudTrack: (..._args: unknown[]) => {
    cloudTrackFactoryMock(..._args);
    cloudTrackInstanceMock.getSnapshot.mockImplementation(
      () => cloudSnapshotRef.current
    );
    return cloudTrackInstanceMock;
  },
}));

vi.mock('../../../../runtime/online/processingEngine', () => ({
  createSttOnlineProcessingEngine: (...args: unknown[]) => {
    const input = args[0] as {
      maxSeconds: number;
      format: unknown;
      source: unknown;
      vad: unknown;
    };
    cloudTrackFactoryMock({
      maxSeconds: input.maxSeconds,
      format: input.format,
      source: input.source,
    });
    vadStateMachineFactoryMock(input.vad);
    cloudTrackInstanceMock.getSnapshot.mockImplementation(
      () => cloudSnapshotRef.current
    );
    return {
      engine: {},
      cloudTrack: cloudTrackInstanceMock,
      onlineVad: vadStateMachineInstanceMock,
    };
  },
}));

vi.mock('../../../../runtime/online/vadStateMachine', () => ({
  createSttOnlineVadStateMachine: (..._args: unknown[]) => {
    vadStateMachineFactoryMock(..._args);
    return vadStateMachineInstanceMock;
  },
}));

vi.mock('../../../../runtime/online/refineQueue', () => ({
  createSttOnlineRefineQueue: (..._args: unknown[]) => {
    refineQueueFactoryMock(..._args);
    return refineQueueInstanceMock;
  },
}));

vi.mock('../../../../runtime/online/refineAnalyzer', () => ({
  createSttOnlineRefineAnalyzer: (..._args: unknown[]) => {
    refineAnalyzerFactoryMock(..._args);
    return refineAnalyzerInstanceMock;
  },
}));

export const createSession = () => {
  let dataHandler: ((chunk: any) => void) | null = null;
  const discardPendingAudio = vi.fn().mockResolvedValue(undefined);
  const flushPendingAudio = vi.fn().mockResolvedValue(undefined);
  return {
    session: {
      onData: vi.fn().mockImplementation((handler: (chunk: any) => void) => {
        dataHandler = handler;
      }),
      offData: vi.fn(),
      start: vi.fn().mockResolvedValue(undefined),
      stop: vi.fn().mockResolvedValue(undefined),
      discardPendingAudio,
      flushPendingAudio,
    },
    discardPendingAudio,
    flushPendingAudio,
    emitChunk: (chunk: unknown) => {
      dataHandler?.(chunk);
    },
  };
};

export const baseChunk = {
  data: new Int16Array([0, 1200, 2400, 0]),
  format: {
    sampleRate: 16_000,
    channels: 1,
    bitDepth: 16,
  },
  timestamp: 1,
  source: 'system' as const,
};

export const createTestWavPcm16 = (samples: Int16Array): Uint8Array => {
  const dataSize = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const writeString = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index += 1) {
      view.setUint8(offset + index, value.charCodeAt(index));
    }
  };
  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 16_000, true);
  view.setUint32(28, 32_000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);
  let offset = 44;
  for (const sample of samples) {
    view.setInt16(offset, sample, true);
    offset += 2;
  }
  return new Uint8Array(buffer);
};

/**
 * 中文：创建控制器测试使用的冻结 STT 路由，避免测试通过已删除的 Provider setter 配置运行时。
 *
 * @param providerId 中文：本次测试选择的云端 STT Provider。
 * @param source 中文：本次测试选择的直连或 Server 来源。
 * @param model 中文：本次测试使用的模型标识。
 */
export const createTestSttRoute = (
  /** 中文：控制器测试选择的 Provider。 */
  providerId: 'openai' | 'tencent-asr' = 'tencent-asr',
  /** 中文：控制器测试选择的执行来源。 */
  source: 'byok' | 'server' = 'byok',
  /** 中文：控制器测试使用的模型。 */
  model = providerId === 'tencent-asr' ? 'SentenceRecognition' : 'whisper-1'
): SttCapabilityRoute =>
  Object.freeze({
    /** 中文：测试路由固定属于 STT 能力域。 */
    domain: 'stt' as const,
    /** 中文：本次测试冻结的 Provider。 */
    providerId,
    /** 中文：测试路由冻结 Provider 下的当前 STT 服务。 */
    serviceId:
      providerId === 'tencent-asr' ? 'tencent-sentence' : 'openai-window',
    /** 中文：测试服务采用单次请求执行形态。 */
    executionKind: 'unary',
    /** 中文：本次测试冻结的执行来源。 */
    source,
    /** 中文：Tencent 使用句窗模式，其余测试使用连续窗口模式。 */
    mode:
      providerId === 'tencent-asr'
        ? 'sentence_window_commit'
        : 'continuous_stream',
    /** 中文：控制器测试冻结设备音频来源。 */
    audioSource: 'audio_device',
    /** 中文：本次测试冻结的模型。 */
    model,
    /** 中文：本次测试路由的稳定选择身份。 */
    selectionKey: `stt:${providerId}:${source}:${model}`,
    /** 中文：测试不模拟设置阶段自动降级。 */
    fallbackReason: null,
  });

export const setupSttBatchControllerTestEnv = () => {
  const originalAudio = globalThis.Audio;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.AUDIO_VAD_ENGINE = undefined;
    process.env['audio.vad.engine'] = undefined;
    process.env.AUDIO_VAD_COMPACT_ENABLED = undefined;
    process.env['audio.vad.compact'] = undefined;
    URL.createObjectURL = vi.fn().mockReturnValue('blob:preview');
    URL.revokeObjectURL = vi.fn();
    cloudSnapshotRef.current = null;
    cloudTrackFactoryMock.mockClear();
    cloudTrackInstanceMock.appendSegment.mockClear();
    cloudTrackInstanceMock.replaceRange.mockClear();
    cloudTrackInstanceMock.dropRange.mockClear();
    cloudTrackInstanceMock.getSnapshot.mockReset();
    cloudTrackInstanceMock.getSnapshot.mockImplementation(
      () => cloudSnapshotRef.current
    );
    cloudTrackInstanceMock.getTailPcm.mockReset();
    cloudTrackInstanceMock.getTailPcm.mockReturnValue(new Int16Array());
    cloudTrackInstanceMock.getBufferedSeconds.mockReset();
    cloudTrackInstanceMock.getBufferedSeconds.mockReturnValue(0);
    cloudTrackInstanceMock.getStats.mockReset();
    cloudTrackInstanceMock.getStats.mockReturnValue({
      segmentCount: 0,
      totalSamples: 0,
    });
    cloudTrackInstanceMock.reset.mockClear();
    refineAnalyzerFactoryMock.mockClear();
    refineAnalyzerInstanceMock.analyze.mockClear();
    refineQueueFactoryMock.mockClear();
    refineQueueInstanceMock.enqueue.mockClear();
    refineQueueInstanceMock.drain.mockClear();
    refineQueueInstanceMock.clear.mockClear();
    refineQueueInstanceMock.getStats.mockClear();
    vadStateMachineFactoryMock.mockClear();
    vadStateMachineInstanceMock.process.mockReset();
    vadStateMachineInstanceMock.flush.mockReset();
    vadStateMachineInstanceMock.updateConfig.mockReset();
    vadStateMachineInstanceMock.reset.mockReset();
    vadStateMachineInstanceMock.snapshot.mockReset();
    vadStateMachineInstanceMock.process.mockReturnValue([]);
    vadStateMachineInstanceMock.flush.mockReturnValue([]);
    vadStateMachineInstanceMock.snapshot.mockReturnValue({ mode: 'idle' });
  });

  afterEach(() => {
    globalThis.Audio = originalAudio;
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });
};
