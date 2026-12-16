// @vitest-environment jsdom
// Tests for main screen device refresh behavior.
import { describe, expect, it, vi } from 'vitest';

import { createLoadDevices } from '../mainState.devices';

describe('mainState.devices', () => {
  it('保留与实际音频采集相同命名空间的已选设备，不被原生 UID 列表覆盖', async () => {
    const setInputDevices = vi.fn();
    const setSelectedAudioDeviceId = vi.fn();
    const listNativeDevices = vi.fn().mockResolvedValue([
      { deviceId: 'core-audio-uid', label: 'BlackHole 2ch' },
    ]);
    const listBrowserDevices = vi.fn().mockResolvedValue([
      { deviceId: 'browser-device-id', label: 'MacBook 麦克风' },
    ]);
    const loader = createLoadDevices({
      app: {
        /** 中文：模拟旧 Provider 枚举返回的 CoreAudio UID。 */
        stt: { listInputDevices: listNativeDevices },
        /** 中文：实际 getUserMedia 采集使用的浏览器设备 ID。 */
        audioDevices: { listInputDevices: listBrowserDevices },
        logger: { info: vi.fn() },
      } as unknown as typeof window.App,
      /** 中文：模拟用户已经选择了可被 getUserMedia 使用的设备。 */
      selectedAudioDeviceId: 'browser-device-id',
      setSelectedAudioDeviceId,
      selectedLocalAudioDeviceId: null,
      setLocalAudioDeviceId: vi.fn(),
      lastDeviceSignatureRef: { current: '' },
      lastLocalDeviceSignatureRef: { current: '' },
      refreshVersionRef: { current: 0 },
      setInputDevices,
      setLocalInputDevices: vi.fn(),
    });

    await loader('manual');

    expect(listNativeDevices).not.toHaveBeenCalled();
    expect(listBrowserDevices).toHaveBeenCalledTimes(1);
    expect(setSelectedAudioDeviceId).not.toHaveBeenCalled();
    expect(setInputDevices).toHaveBeenCalledWith([
      { deviceId: 'browser-device-id', label: 'MacBook 麦克风' },
    ]);
  });

  it('does not select a local device when no local preference is saved', async () => {
    const setLocalAudioDeviceId = vi.fn();
    const loader = createLoadDevices({
      app: {
        audioDevices: {
          listInputDevices: vi.fn().mockResolvedValue([
            { deviceId: 'browser-device-id', label: 'MacBook 麦克风' },
          ]),
        },
        logger: { info: vi.fn() },
      } as unknown as typeof window.App,
      selectedAudioDeviceId: 'system',
      setSelectedAudioDeviceId: vi.fn(),
      selectedLocalAudioDeviceId: null,
      setLocalAudioDeviceId,
      lastDeviceSignatureRef: { current: '' },
      lastLocalDeviceSignatureRef: { current: '' },
      refreshVersionRef: { current: 0 },
      setInputDevices: vi.fn(),
      setLocalInputDevices: vi.fn(),
    });

    await loader('initial');

    expect(setLocalAudioDeviceId).not.toHaveBeenCalled();
  });
  it('falls back stale selected device to system when not in refreshed browser list', async () => {
    const setInputDevices = vi.fn();
    const setSelectedAudioDeviceId = vi.fn();
    const listInputDevices = vi.fn().mockResolvedValue([
      {
        deviceId: 'BlackHole2ch_UID',
        label: 'BlackHole 2ch',
      },
    ]);
    const loader = createLoadDevices({
      app: {
        /** 中文：浏览器设备 ID 与后续 getUserMedia 采集使用同一命名空间。 */
        audioDevices: { listInputDevices },
        logger: {
          info: vi.fn(),
        },
      } as unknown as typeof window.App,
      selectedAudioDeviceId: '1E37BDFC-AE1F-400C-8901-0D0100000003',
      setSelectedAudioDeviceId,
      selectedLocalAudioDeviceId: null,
      setLocalAudioDeviceId: vi.fn(),
      lastDeviceSignatureRef: { current: '' },
      lastLocalDeviceSignatureRef: { current: '' },
      refreshVersionRef: { current: 0 },
      setInputDevices,
      setLocalInputDevices: vi.fn(),
    });

    await loader('initial');

    expect(setSelectedAudioDeviceId).toHaveBeenCalledWith('system');
    expect(setInputDevices).toHaveBeenCalledWith([
      {
        deviceId: 'BlackHole2ch_UID',
        label: 'BlackHole 2ch',
      },
    ]);
  });

  it('keeps system selection without forcing updates', async () => {
    const setSelectedAudioDeviceId = vi.fn();
    const loader = createLoadDevices({
      app: {
        audioDevices: {
          listInputDevices: vi.fn().mockResolvedValue([
            {
              deviceId: 'browser-device-id',
              label: 'BlackHole 2ch',
            },
          ]),
        },
        logger: {
          info: vi.fn(),
        },
      } as unknown as typeof window.App,
      selectedAudioDeviceId: 'system',
      setSelectedAudioDeviceId,
      selectedLocalAudioDeviceId: null,
      setLocalAudioDeviceId: vi.fn(),
      lastDeviceSignatureRef: { current: '' },
      lastLocalDeviceSignatureRef: { current: '' },
      refreshVersionRef: { current: 0 },
      setInputDevices: vi.fn(),
      setLocalInputDevices: vi.fn(),
    });

    await loader('initial');

    expect(setSelectedAudioDeviceId).not.toHaveBeenCalled();
  });

  it('设备枚举失败时保留已有选择和列表，不能误回退到系统音频', async () => {
    const setSelectedAudioDeviceId = vi.fn();
    const setInputDevices = vi.fn();
    const loader = createLoadDevices({
      app: {
        audioDevices: {
          listInputDevices: vi.fn().mockRejectedValue(new Error('denied')),
        },
        logger: {
          info: vi.fn(),
        },
      } as unknown as typeof window.App,
      selectedAudioDeviceId: 'stale-device-id',
      setSelectedAudioDeviceId,
      selectedLocalAudioDeviceId: null,
      setLocalAudioDeviceId: vi.fn(),
      lastDeviceSignatureRef: { current: '' },
      lastLocalDeviceSignatureRef: { current: '' },
      refreshVersionRef: { current: 0 },
      setInputDevices,
      setLocalInputDevices: vi.fn(),
    });

    await loader('initial');

    expect(setSelectedAudioDeviceId).not.toHaveBeenCalled();
    expect(setInputDevices).not.toHaveBeenCalled();
  });

  it('设备枚举暂时为空时保留已有选择和列表，等待下一次刷新', async () => {
    const setSelectedAudioDeviceId = vi.fn();
    const setInputDevices = vi.fn();
    const loader = createLoadDevices({
      app: {
        audioDevices: {
          listInputDevices: vi.fn().mockResolvedValue([]),
        },
        logger: {
          info: vi.fn(),
        },
      } as unknown as typeof window.App,
      selectedAudioDeviceId: 'stale-device-id',
      setSelectedAudioDeviceId,
      selectedLocalAudioDeviceId: null,
      setLocalAudioDeviceId: vi.fn(),
      lastDeviceSignatureRef: { current: '' },
      lastLocalDeviceSignatureRef: { current: '' },
      refreshVersionRef: { current: 0 },
      setInputDevices,
      setLocalInputDevices: vi.fn(),
    });

    await loader('initial');

    expect(setSelectedAudioDeviceId).not.toHaveBeenCalled();
    expect(setInputDevices).not.toHaveBeenCalled();
  });

  it('旧设备刷新晚于新选择完成时，不能覆盖新选择', async () => {
    let resolveOldDevices!: (
      devices: Array<{ deviceId: string; label: string }>
    ) => void;
    const oldDevicesPromise = new Promise<
      Array<{ deviceId: string; label: string }>
    >(resolve => {
      resolveOldDevices = resolve;
    });
    const refreshVersionRef = { current: 0 };
    const setSelectedAudioDeviceId = vi.fn();
    const setInputDevices = vi.fn();
    const setLocalInputDevices = vi.fn();
    const createInput = (
      /** 中文：模拟一次刷新开始时捕获的设备选择快照。 */
      selectedAudioDeviceId: string,
      /** 中文：模拟本次刷新对应的异步浏览器枚举结果。 */
      listInputDevices: () => Promise<
        Array<{ deviceId: string; label: string }>
      >
    ) =>
      createLoadDevices({
        app: {
          audioDevices: { listInputDevices },
          logger: { info: vi.fn() },
        } as unknown as typeof window.App,
        selectedAudioDeviceId,
        setSelectedAudioDeviceId,
        selectedLocalAudioDeviceId: null,
        setLocalAudioDeviceId: vi.fn(),
        lastDeviceSignatureRef: { current: '' },
        lastLocalDeviceSignatureRef: { current: '' },
        setInputDevices,
        setLocalInputDevices,
        refreshVersionRef,
      });
    const oldLoader = createInput('old-device-id', () => oldDevicesPromise);
    const newLoader = createInput('new-device-id', async () => [
      { deviceId: 'new-device-id', label: '新设备' },
    ]);

    const oldRefresh = oldLoader('devicechange');
    const newRefresh = newLoader('manual');
    await newRefresh;
    resolveOldDevices([{ deviceId: 'other-device-id', label: '其他设备' }]);
    await oldRefresh;

    expect(setSelectedAudioDeviceId).not.toHaveBeenCalled();
    expect(setInputDevices).toHaveBeenCalledTimes(1);
    expect(setInputDevices).toHaveBeenCalledWith([
      { deviceId: 'new-device-id', label: '新设备' },
    ]);
  });
});
