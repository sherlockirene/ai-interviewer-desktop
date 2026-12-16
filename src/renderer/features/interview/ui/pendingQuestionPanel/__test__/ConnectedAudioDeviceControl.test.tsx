// 中文：双方电平分别来自 STT 遥测和己方真实录音 PCM。
// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { publishSttLevelTelemetry, __resetSttLevelTelemetryStoreForTests } from 'renderer/shared/runtime/sttTelemetry/sttLevelTelemetryStore';
import { AudioDeviceContext, ConnectedAudioDeviceControl } from '../ConnectedAudioDeviceControl';

afterEach(() => __resetSttLevelTelemetryStoreForTests());
it('随不同来源数据分别更新并在停止时归零', () => {
  let audioListener: ((chunk: { data: Int16Array }) => void) | undefined;
  const unsubscribe = vi.fn();
  const context = {
    remoteDevices: [{ id: 'system', label: '系统音频', isActive: true }],
    onRemoteDeviceChange: vi.fn(), onRefresh: vi.fn(), locked: false,
    subscribeLocal: (listener: (chunk: { data: Int16Array }) => void) => { audioListener = listener; return unsubscribe; },
  };
  const props = { listening: true, localEnabled: true, localDeviceId: 'mic', remoteDeviceId: 'system', localDevices: [{ deviceId: 'mic', label: '麦克风' }], onLocalEnabledChange: vi.fn(), onLocalDeviceChange: vi.fn() };
  const { rerender, unmount } = render(<AudioDeviceContext.Provider value={context}><ConnectedAudioDeviceControl {...props} /></AudioDeviceContext.Provider>);
  act(() => publishSttLevelTelemetry({ level: 0.4, bufferedSeconds: 0 }));
  act(() => audioListener?.({ data: new Int16Array([12000, 12000]) }));
  expect(screen.getByTestId('remote-audio-meter').getAttribute('data-level')).toBe('0.4');
  expect(Number(screen.getByTestId('local-audio-meter').getAttribute('data-level'))).toBeGreaterThan(0);
  rerender(<AudioDeviceContext.Provider value={context}><ConnectedAudioDeviceControl {...props} listening={false} /></AudioDeviceContext.Provider>);
  expect(screen.getByTestId('remote-audio-meter').getAttribute('data-level')).toBe('0');
  expect(screen.getByTestId('local-audio-meter').getAttribute('data-level')).toBe('0');
  unmount(); expect(unsubscribe).toHaveBeenCalled();
});
