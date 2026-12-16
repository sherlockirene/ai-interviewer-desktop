import { describe, expect, it, vi } from 'vitest';

import type { SttAudioInputPort } from 'preload/ai/request/stt/sttAudioInputPort';
import type { AudioCaptureConfig, AudioChunk } from 'shared/audio/types';
import type { SttAudioSourceKind } from 'shared/stt/types';
import type { SttAudioSourceResolutionInput } from '../sttAudioSourceRegistry';
import {
  createSttAudioSourceInput,
  createSttAudioSourceRegistry,
  resolveSttAudioSourceKind,
} from '../sttAudioSourceRegistry';

const createPort = () => {
  let listener: ((chunk: AudioChunk) => void) | undefined;
  const port: SttAudioInputPort & {
    /** 中文：测试向当前来源端口注入一块统一音频。 */
    emit: (chunk: AudioChunk) => void;
  } = {
    onData: vi.fn(nextListener => {
      listener = nextListener;
    }),
    offData: vi.fn(nextListener => {
      if (listener === nextListener) {
        listener = undefined;
      }
    }),
    discardPendingAudio: vi.fn().mockResolvedValue(undefined),
    prepare: vi.fn().mockResolvedValue(undefined),
    cancelPreparation: vi.fn().mockResolvedValue(undefined),
    start: vi.fn().mockResolvedValue(undefined),
    stop: vi.fn().mockResolvedValue(undefined),
    emit: chunk => listener?.(chunk),
  };
  return port;
};

describe('STT 音频来源注册表', () => {
  it('底层来源不支持交付尾音时传递明确错误', async () => {
    const registry = createSttAudioSourceRegistry({ createDeviceAudio: createPort });
    const input = createSttAudioSourceInput(registry);
    await input.start({ audioSource: 'audio_device', mode: 'device' });
    await expect(Promise.resolve().then(() => input.flushPendingAudio?.())).rejects.toThrow('stt_audio_flush_unsupported');
  });
  it('活动来源收尾时转发尾音交付', async () => {
    const devicePort = Object.assign(createPort(), {
      flushPendingAudio: vi.fn().mockResolvedValue(undefined),
    });
    const registry = createSttAudioSourceRegistry({
      createDeviceAudio: () => devicePort,
    });
    const input = createSttAudioSourceInput(registry) as SttAudioInputPort & {
      flushPendingAudio?: () => Promise<void> | void;
    };
    await input.start({ audioSource: 'audio_device', mode: 'device' });
    await input.flushPendingAudio?.();
    expect(devicePort.flushPendingAudio).toHaveBeenCalledOnce();
  });

  it('没有显式来源时拒绝通过残留 deviceId 猜测音频来源', () => {
    expect(() =>
      resolveSttAudioSourceKind({
        /** 中文：模拟旧配置遗留的设备标识。 */
        deviceId: 'legacy-device',
      } as unknown as SttAudioSourceResolutionInput)
    ).toThrow('audioSource');
  });

  it('按中性来源创建输入端口，不接收 Provider 或业务参数', async () => {
    const systemPort = createPort();
    const devicePorts = [createPort(), createPort()];
    const recordingPort = createPort();
    let devicePortIndex = 0;
    const factories = {
      /** 中文：测试系统音频来源工厂，不负责选择识别 Provider。 */
      createSystemAudio: vi.fn(() => systemPort),
      /** 中文：测试麦克风/设备来源工厂，不负责选择识别 Provider。 */
      createDeviceAudio: vi.fn(() => devicePorts[devicePortIndex++]),
      /** 中文：测试保存音频来源工厂，不负责执行转写请求。 */
      createRecordingAudio: vi.fn(() => recordingPort),
    };
    const registry = createSttAudioSourceRegistry(factories);

    const sources: SttAudioSourceKind[] = [
      'system_audio',
      'microphone',
      'audio_device',
      'recording',
    ];
    const resolved = sources.map(source => registry.resolve(source));

    expect(resolved.map(source => source.kind)).toEqual(sources);
    const systemInput = registry.create('system_audio');
    const microphoneInput = registry.create('microphone');
    const deviceInput = registry.create('audio_device');
    const recordingInput = registry.create('recording');

    expect(systemInput).not.toBe(systemPort);
    expect(microphoneInput).not.toBe(devicePorts[0]);
    expect(deviceInput).not.toBe(devicePorts[1]);
    expect(recordingInput).toBe(recordingPort);
    expect(factories.createSystemAudio).toHaveBeenCalledOnce();
    expect(factories.createDeviceAudio).toHaveBeenCalledTimes(2);
    expect(factories.createRecordingAudio).toHaveBeenCalledOnce();
  });

  it('每个来源注册描述声明自己的采集权限', () => {
    const registry = createSttAudioSourceRegistry();

    expect(registry.resolve('system_audio').requiredPermissions).toEqual([
      'screen',
    ]);
    expect(registry.resolve('microphone').requiredPermissions).toEqual([
      'microphone',
    ]);
    expect(registry.resolve('audio_device').requiredPermissions).toEqual([
      'microphone',
    ]);
    expect(registry.resolve('recording').requiredPermissions).toEqual([]);
  });

  it('系统音频来源显式固定 system，设备来源显式固定 device', async () => {
    const systemPort = createPort();
    const devicePort = createPort();
    const registry = createSttAudioSourceRegistry({
      /** 中文：系统音频来源的可控输入端口。 */
      createSystemAudio: () => systemPort,
      /** 中文：设备音频来源的可控输入端口。 */
      createDeviceAudio: () => devicePort,
      /** 中文：保存音频来源的可控输入端口。 */
      createRecordingAudio: () => createPort(),
    });
    const config: AudioCaptureConfig = {
      /** 中文：测试保留采样率等公共采集参数。 */
      sampleRate: 16_000,
      /** 中文：旧调用方可能仍传入 system 魔法设备值。 */
      deviceId: 'system',
    };

    await registry.create('system_audio').start({
      ...config,
      audioSource: 'system_audio',
    });
    await registry.create('audio_device').start({
      mode: 'device',
      deviceId: 'mic-1',
      audioSource: 'audio_device',
    });

    expect(systemPort.start).toHaveBeenCalledWith({
      ...config,
      audioSource: 'system_audio',
      /** 中文：来源注册表不允许系统音频被旧 deviceId 语义覆盖。 */
      mode: 'system',
    });
    expect(devicePort.start).toHaveBeenCalledWith({
      audioSource: 'audio_device',
      /** 中文：设备来源统一进入设备采集分支。 */
      mode: 'device',
      deviceId: 'mic-1',
    });
  });

  it('统一输入端口按每次启动的来源选择 Source，并转发后续音频事件', async () => {
    const systemPort = createPort();
    const devicePort = createPort();
    const registry = createSttAudioSourceRegistry({
      /** 中文：测试应用内系统音频来源端口。 */
      createSystemAudio: () => systemPort,
      /** 中文：测试麦克风/设备来源端口。 */
      createDeviceAudio: () => devicePort,
    });
    const input = createSttAudioSourceInput(registry);
    const listener = vi.fn();
    const chunk: AudioChunk = {
      /** 中文：测试事件使用统一 PCM16 格式。 */
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      /** 中文：测试来源端口产生的最小音频块。 */
      data: new Int16Array([1, 2]),
      /** 中文：测试音频事件的固定时间戳。 */
      timestamp: 1,
      /** 中文：测试当前音频来自系统来源。 */
      source: 'system',
    };
    input.onData(listener);

    await input.start({ mode: 'system', audioSource: 'system_audio' });
    systemPort.emit(chunk);
    expect(listener).toHaveBeenCalledWith(chunk);
    await input.stop();

    await input.start({
      mode: 'device',
      deviceId: 'mic-1',
      audioSource: 'audio_device',
    });
    expect(devicePort.start).toHaveBeenCalledWith({
      mode: 'device',
      deviceId: 'mic-1',
      audioSource: 'audio_device',
    });
    await input.stop();
    expect(systemPort.stop).toHaveBeenCalledOnce();
    expect(devicePort.stop).toHaveBeenCalledOnce();
  });

  it('预启动来源后，正式启动复用同一个来源端口', async () => {
    const systemPort = createPort();
    const registry = createSttAudioSourceRegistry({
      /** 中文：测试系统音频来源端口的预启动和正式启动复用。 */
      createSystemAudio: () => systemPort,
    });
    const input = createSttAudioSourceInput(registry) as SttAudioInputPort & {
      /** 中文：统一输入端口的预启动能力，必须不创建第二个来源。 */
      prepare: (config: AudioCaptureConfig) => Promise<void>;
    };
    const config: AudioCaptureConfig = {
      mode: 'system',
      audioSource: 'system_audio',
    };

    await input.prepare(config);
    await input.start(config);

    expect(systemPort.prepare).toHaveBeenCalledWith(config);
    expect(systemPort.start).toHaveBeenCalledWith(config);
    expect(systemPort.start).toHaveBeenCalledOnce();
    await input.stop();
  });
});
