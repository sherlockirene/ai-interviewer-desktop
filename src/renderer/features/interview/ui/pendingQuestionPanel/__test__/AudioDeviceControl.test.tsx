// 中文：统一入口展示双方真实电平，继续遵守采集中设备锁定。
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AudioDeviceControl } from '../AudioDeviceControl';

afterEach(cleanup);

it('展示独立电平并保留刷新和采集锁定', () => {
  const refresh = vi.fn();
  const toggle = vi.fn();
  const props = {
    remoteLevel: 0.25, localLevel: 0.9, listening: true, localEnabled: true,
    remoteDevices: [{ id: 'system', label: '系统音频', isActive: true }],
    localDevices: [{ deviceId: 'mic', label: '麦克风' }],
    remoteDeviceId: 'system', localDeviceId: 'mic', locked: true,
    onRemoteDeviceChange: vi.fn(), onLocalDeviceChange: vi.fn(),
    onRefresh: refresh, onLocalEnabledChange: toggle,
  };
  const { rerender } = render(<AudioDeviceControl {...props} />);
  expect(screen.getByTestId('remote-audio-meter').getAttribute('data-level')).toBe('0.25');
  expect(screen.getByTestId('local-audio-meter').getAttribute('data-level')).toBe('0.9');
  fireEvent.click(screen.getByTestId('audio-devices-toggle'));
  expect(screen.getByTestId('audio-devices-panel').getAttribute('style')).toContain('ui-surface-sidebar');
  expect(screen.getByTestId('audio-devices-panel').className).toContain('backdrop-blur');
  fireEvent.click(screen.getByTestId('audio-devices-refresh'));
  expect(refresh).toHaveBeenCalledOnce();
  expect(screen.getByRole('switch')).toHaveProperty('disabled', true);
  expect(screen.getByTestId('audio-device-select')).toHaveProperty('disabled', true);
  rerender(<AudioDeviceControl {...props} locked={false} listening={false} />);
  fireEvent.click(screen.getByRole('switch'));
  expect(toggle).toHaveBeenCalledWith(false);
});

it('来源需要处理时在收起的统一入口保留提示', () => {
  render(<AudioDeviceControl remoteLevel={0} localLevel={0} listening={false} localEnabled={false} remoteDevices={[]} localDevices={[]} remoteDeviceId="system" localDeviceId={null} locked={false} onRemoteDeviceChange={vi.fn()} onLocalDeviceChange={vi.fn()} onRefresh={vi.fn()} onLocalEnabledChange={vi.fn()} remotePermission={{ routeId: 'other', sourceKind: 'system_audio', active: true, status: 'needs_user_action', rawStatus: 'denied', evidence: null, action: 'open_settings', resultCode: null, checkedAt: null }} />);
  expect(screen.getByTestId('audio-source-attention')).toBeTruthy();
  fireEvent.click(screen.getByTestId('audio-devices-toggle'));
  expect(screen.getByTestId('audio-devices-remote-permission')).toBeTruthy();
});

it('默认别名和同一设备在两路间不能重复选择，并保留禁用原因', () => {
  const props = {remoteLevel:0, localLevel:0, listening:false, localEnabled:true, remoteDevices:[{id:'system',label:'系统音频',isActive:false},{id:'default',label:'Default - 麦克风',isActive:false,groupId:'same'},{id:'mic',label:'麦克风',isActive:true,groupId:'same'},{id:'other',label:'另一设备',isActive:false,groupId:'other'}], localDevices:[{deviceId:'default',label:'Default - 麦克风',groupId:'same'},{deviceId:'mic',label:'麦克风',groupId:'same'},{deviceId:'other',label:'另一设备',groupId:'other'}], remoteDeviceId:'mic', localDeviceId:'other', locked:false, onRemoteDeviceChange:vi.fn(), onLocalDeviceChange:vi.fn(), onRefresh:vi.fn(), onLocalEnabledChange:vi.fn()};
  render(<AudioDeviceControl {...props} />);
  fireEvent.click(screen.getByTestId('audio-devices-toggle'));
  fireEvent.click(screen.getByTestId('local-audio-device-select'));
  expect(document.querySelector('[role=option][data-device-option=default]')).toBeNull();
  expect(screen.getByRole('option', { name: '麦克风' })).toHaveProperty('disabled', true);
  fireEvent.click(screen.getByTestId('audio-device-select'));
  expect(screen.getAllByRole('option', { name: /另一设备/ }).some(option => (option as HTMLButtonElement).disabled)).toBe(true);
});

it('已有冲突配置在面板中明确提示并保留原选择', () => {
  render(<AudioDeviceControl remoteLevel={0} localLevel={0} listening={false} localEnabled remoteDevices={[{id:'default',label:'Default - mic',isActive:true,groupId:'g'}]} localDevices={[{deviceId:'default',label:'Default - mic',groupId:'g'},{deviceId:'mic',label:'mic',groupId:'g'}]} remoteDeviceId="default" localDeviceId="mic" locked={false} onRemoteDeviceChange={vi.fn()} onLocalDeviceChange={vi.fn()} onRefresh={vi.fn()} onLocalEnabledChange={vi.fn()} />);
  fireEvent.click(screen.getByTestId('audio-devices-toggle'));
  expect(screen.getByTestId('audio-device-conflict')).toBeTruthy();
  expect(screen.getByTestId('local-audio-device-select').textContent).toContain('mic');
});

it('可确认默认别名时同一设备只显示一次，保留已有默认选择语义', () => {
  const base = {remoteLevel:0,localLevel:0,listening:false,localEnabled:true,remoteDevices:[{id:'system',label:'系统音频',isActive:false},{id:'default',label:'Default - A',isActive:true,groupId:'g'},{id:'a',label:'A',isActive:false,groupId:'g'},{id:'b',label:'B',isActive:false,groupId:'b'}],localDevices:[{deviceId:'default',label:'Default - A',groupId:'g'},{deviceId:'a',label:'A',groupId:'g'},{deviceId:'b',label:'B',groupId:'b'}],remoteDeviceId:'default',localDeviceId:'b',locked:false,onRemoteDeviceChange:vi.fn(),onLocalDeviceChange:vi.fn(),onRefresh:vi.fn(),onLocalEnabledChange:vi.fn()};
  render(<AudioDeviceControl {...base}/>);
  fireEvent.click(screen.getByTestId('audio-devices-toggle'));
  fireEvent.click(screen.getByTestId('audio-device-select'));
  const remote = document.querySelector('[data-testid="audio-device-select"]')!.parentElement!;
  expect(remote.querySelector('[data-device-option="default"]')).toBeTruthy();
  expect(remote.querySelector('[data-device-option="a"]')).toBeNull();
  fireEvent.click(screen.getByTestId('local-audio-device-select'));
  const local = document.querySelector('[data-testid="local-audio-device-select"]')!.parentElement!;
  expect(local.querySelector('[data-device-option="default"]')).toBeNull();
  expect(local.querySelector('[data-device-option="a"]')).toBeTruthy();
});

it('分组缺失时保留别名与设备，不猜测二者相同', () => {
  render(<AudioDeviceControl remoteLevel={0} localLevel={0} listening={false} localEnabled={false} remoteDevices={[{id:'default',label:'Default - A',isActive:false},{id:'a',label:'A',isActive:true}]} localDevices={[{deviceId:'default',label:'Default - A'},{deviceId:'a',label:'A'}]} remoteDeviceId="a" localDeviceId={null} locked={false} onRemoteDeviceChange={vi.fn()} onLocalDeviceChange={vi.fn()} onRefresh={vi.fn()} onLocalEnabledChange={vi.fn()} />);
  fireEvent.click(screen.getByTestId('audio-devices-toggle'));
  fireEvent.click(screen.getByTestId('audio-device-select'));
  expect(document.querySelector('[data-device-option="default"]')).toBeTruthy();
  expect(document.querySelector('[data-device-option="a"]')).toBeTruthy();
});
