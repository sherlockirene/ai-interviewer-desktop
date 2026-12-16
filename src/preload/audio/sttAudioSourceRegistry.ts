import type { SttAudioInputPort } from 'preload/ai/request/stt/sttAudioInputPort';
import type { AudioCaptureConfig, AudioChunk } from 'shared/audio/types';
import type { PermissionId } from 'shared/permissions/types';
import type { SttAudioInput, SttAudioSourceKind } from 'shared/stt/types';
import { createSttStoredAudioInputPort } from '../stt/orchestration/streaming/storedAudioInput';
import { SystemAudioInput } from './SystemAudioInput';

/** 中文：保存音频来源读取函数；只负责向来源端提供已存储的统一音频。 */
export type SttStoredAudioReader = (
  /** 中文：读取过程使用的取消信号。 */
  signal: AbortSignal
) => Promise<SttAudioInput>;

/** 中文：创建来源端口时可注入的文件读取和时间依赖。 */
export type SttAudioSourceCreateOptions = {
  /** 中文：保存音频来源必须提供的底层读取函数。 */
  readAudio?: SttStoredAudioReader;
  /** 中文：保存音频分片时间戳依赖；未提供时使用当前时间。 */
  now?: () => number;
};

/** 中文：单个中性音频来源的注册描述；不包含 Provider、模型和业务状态。 */
export type SttAudioSourceAdapter = {
  /** 中文：该适配器负责的音频来源类型。 */
  kind: SttAudioSourceKind;
  /** 中文：该来源启动前必须满足的系统权限声明。 */
  requiredPermissions: readonly PermissionId[];
  /** 中文：为一次独立 STT 会话创建新的输入端口。 */
  create: (options?: SttAudioSourceCreateOptions) => SttAudioInputPort;
};

/** 中文：STT 音频来源注册表；每次 create 都创建隔离的来源实例。 */
export type SttAudioSourceRegistry = {
  /** 中文：按中性音频来源取得注册描述。 */
  resolve: (kind: SttAudioSourceKind) => SttAudioSourceAdapter;
  /** 中文：创建一次独立 STT 会话使用的来源端口。 */
  create: (
    /** 中文：本次会话要求的音频来源。 */
    kind: SttAudioSourceKind,
    /** 中文：保存音频来源的可选读取依赖。 */
    options?: SttAudioSourceCreateOptions
  ) => SttAudioInputPort;
};

/** 中文：来源端口工厂；测试和平台实现可以替换默认浏览器采集。 */
export type SttAudioSourceRegistryFactories = {
  /** 中文：创建系统音频端口；端口本身不选择识别 Provider。 */
  createSystemAudio?: () => SttAudioInputPort;
  /** 中文：创建麦克风或外置设备端口；端口本身不选择识别 Provider。 */
  createDeviceAudio?: () => SttAudioInputPort;
  /** 中文：创建保存音频端口；必须由调用方提供读取依赖。 */
  createRecordingAudio?: (
    /** 中文：保存音频的读取与时间依赖。 */
    options: SttAudioSourceCreateOptions
  ) => SttAudioInputPort;
};

/** 中文：来源解析可消费设置配置或已归一化的底层采集配置。 */
export type SttAudioSourceResolutionInput = {
  /** 中文：设置页显式选择的中性音频来源。 */
  audioSource?: SttAudioSourceKind;
};

/** 中文：只按音频来源配置选择 Source，不读取 Provider 或业务状态。 */
export const resolveSttAudioSourceKind = (
  /** 中文：本次 STT 启动边界冻结的来源配置。 */
  config?: SttAudioSourceResolutionInput
): SttAudioSourceKind => {
  if (!config?.audioSource) {
    throw new Error('STT audioSource is required');
  }
  return config.audioSource;
};

const createConfiguredCapturePort = (
  /** 中文：底层浏览器/原生采集端口。 */
  port: SttAudioInputPort,
  /** 中文：来源注册表为本次端口冻结的中性音频来源。 */
  audioSource: SttAudioSourceKind,
  /** 中文：来源注册表为端口冻结的采集模式。 */
  mode: AudioCaptureConfig['mode']
): SttAudioInputPort => ({
  onData: listener => port.onData(listener),
  offData: listener => port.offData(listener),
  prepare: config =>
    port.prepare?.({
      ...config,
      /** 中文：显式创建的 Source 身份覆盖旧调用方遗漏或错误的来源字段。 */
      audioSource,
      /** 中文：来源注册表的采集模式覆盖底层端口的默认模式。 */
      mode,
    }),
  cancelPreparation: () => port.cancelPreparation?.(),
  start: config =>
    port.start({
      ...config,
      /** 中文：显式创建的 Source 身份覆盖旧调用方遗漏或错误的来源字段。 */
      audioSource,
      /** 中文：来源注册表的采集模式覆盖底层端口的默认模式。 */
      mode,
    }),
  stop: () => port.stop(),
  flushPendingAudio: () => {
    if (!port.flushPendingAudio) throw new Error('stt_audio_flush_unsupported');
    return port.flushPendingAudio();
  },
  discardPendingAudio: () => port.discardPendingAudio?.(),
});

const createDefaultRecordingAudio = (
  /** 中文：保存音频来源的读取与时间依赖。 */
  options: SttAudioSourceCreateOptions
): SttAudioInputPort => {
  if (!options.readAudio) {
    throw new Error('STT recording audio source requires readAudio');
  }
  return createSttStoredAudioInputPort({
    readAudio: options.readAudio,
    ...(options.now ? { now: options.now } : {}),
  });
};

/** 中文：创建默认 STT 音频来源注册表；平台差异只留在来源适配器。 */
export const createSttAudioSourceRegistry = (
  /** 中文：可替换的来源端口工厂；缺省使用现有系统/设备采集实现。 */
  factories: SttAudioSourceRegistryFactories = {}
): SttAudioSourceRegistry => {
  const createSystemAudio =
    factories.createSystemAudio ?? (() => new SystemAudioInput());
  const createDeviceAudio =
    factories.createDeviceAudio ?? (() => new SystemAudioInput());
  const createRecordingAudio =
    factories.createRecordingAudio ?? createDefaultRecordingAudio;

  const entries: Record<SttAudioSourceKind, SttAudioSourceAdapter> = {
    system_audio: {
      /** 中文：系统音频来源只负责屏幕/桌面音频采集。 */
      kind: 'system_audio',
      /** 中文：应用内系统音频捕获使用屏幕录制权限。 */
      requiredPermissions: ['screen'],
      create: () =>
        createConfiguredCapturePort(
          createSystemAudio(),
          'system_audio',
          'system'
        ),
    },
    microphone: {
      /** 中文：麦克风来源只负责默认输入设备采集。 */
      kind: 'microphone',
      /** 中文：麦克风来源使用全局麦克风权限。 */
      requiredPermissions: ['microphone'],
      create: () =>
        createConfiguredCapturePort(
          createDeviceAudio(),
          'microphone',
          'device'
        ),
    },
    audio_device: {
      /** 中文：外置设备来源只负责按 deviceId 采集输入设备。 */
      kind: 'audio_device',
      /** 中文：外置设备来源使用全局麦克风权限。 */
      requiredPermissions: ['microphone'],
      create: () =>
        createConfiguredCapturePort(
          createDeviceAudio(),
          'audio_device',
          'device'
        ),
    },
    recording: {
      /** 中文：保存音频来源只负责读取已存在音频并切成统一片段。 */
      kind: 'recording',
      /** 中文：保存音频不需要实时采集权限。 */
      requiredPermissions: [],
      create: options => createRecordingAudio(options ?? {}),
    },
  };

  return {
    resolve: kind => entries[kind],
    create: (kind, options) => entries[kind].create(options),
  };
};

/**
 * 创建按启动配置路由来源的统一输入端口。
 *
 * Batch 和长会话都可以消费这个端口；它只切换 Source，不选择 Provider，
 * 也不改变上层 AudioCaptureSession 的生命周期语义。
 */
export const createSttAudioSourceInput = (
  /** 中文：提供中性来源适配器的注册表。 */
  registry: SttAudioSourceRegistry
): SttAudioInputPort => {
  /** 中文：统一输入端口的下游监听器集合；不保存 Provider 或业务状态。 */
  const listeners = new Set<(chunk: AudioChunk) => void>();
  let activeSource: SttAudioInputPort | null = null;
  /** 中文：区分已预启动来源和已经正式进入运行态的来源。 */
  let activeSourceStarted = false;

  const forwardChunk = (chunk: AudioChunk): void => {
    for (const listener of [...listeners]) {
      listener(chunk);
    }
  };

  const clearActiveSource = (source: SttAudioInputPort): void => {
    if (activeSource !== source) {
      return;
    }
    source.offData(forwardChunk);
    activeSource = null;
    activeSourceStarted = false;
  };

  const createActiveSource = (
    /** 中文：本次会话冻结的来源配置；只用于选择 Source。 */
    config: AudioCaptureConfig
  ): SttAudioInputPort => {
    const source = registry.create(resolveSttAudioSourceKind(config));
    activeSource = source;
    source.onData(forwardChunk);
    return source;
  };

  return {
    onData: listener => {
      listeners.add(listener);
    },
    offData: listener => {
      listeners.delete(listener);
    },
    prepare: async config => {
      if (activeSourceStarted) {
        throw new Error('STT audio source already running');
      }
      const source = activeSource ?? createActiveSource(config);
      try {
        await source.prepare?.(config);
      } catch (error) {
        clearActiveSource(source);
        throw error;
      }
    },
    cancelPreparation: async () => {
      const source = activeSource;
      if (!source || activeSourceStarted) {
        return;
      }
      try {
        await source.cancelPreparation?.();
      } finally {
        clearActiveSource(source);
      }
    },
    start: async config => {
      if (activeSourceStarted) {
        throw new Error('STT audio source already running');
      }
      const source = activeSource ?? createActiveSource(config);
      activeSourceStarted = true;
      try {
        await source.start(config);
      } catch (error) {
        clearActiveSource(source);
        throw error;
      }
    },
    stop: async () => {
      const source = activeSource;
      if (!source) {
        return;
      }
      try {
        await source.stop();
      } finally {
        clearActiveSource(source);
      }
    },
    flushPendingAudio: () => {
      if (!activeSource?.flushPendingAudio)
        throw new Error('stt_audio_flush_unsupported');
      return activeSource.flushPendingAudio();
    },
    discardPendingAudio: () => activeSource?.discardPendingAudio?.(),
  };
};
