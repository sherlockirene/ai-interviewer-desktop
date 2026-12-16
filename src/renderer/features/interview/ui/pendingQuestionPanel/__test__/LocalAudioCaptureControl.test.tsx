// @vitest-environment jsdom
// 本地录音设备选择的显式状态测试（DeviceSelect 自定义下拉合同）。
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocalAudioCaptureControl } from '../LocalAudioCaptureControl';
import type { SttSourcePermissionState } from 'renderer/features/stt/model/sttSourcePermissionModel';

const roots: Array<ReturnType<typeof createRoot>> = [];

afterEach(() => {
  for (const root of roots.splice(0)) {
    act(() => root.unmount());
  }
  vi.useRealTimers();
  document.body.replaceChildren();
});

const TEXT = {
  localAudioCaptureLabel: '录制本地音频',
  localAudioDeviceLabel: '本地麦克风',
  localAudioSelectDeviceLabel: '请选择本地麦克风',
  localAudioNoDeviceLabel: '暂无可用设备',
  localAudioPermissionChecking: '正在检查麦克风权限',
  localAudioPermissionReady: '麦克风权限已就绪',
  localAudioPermissionRequired: '需要麦克风权限',
  localAudioPermissionUnavailable: '麦克风不可用',
  localAudioPermissionRequest: '请求麦克风权限',
  localAudioPermissionOpenSettings: '打开系统设置',
  localAudioPermissionRetry: '重新检测',
  localAudioPermissionSwitchSource: '更换音频来源',
  localAudioPermissionStatusLabels: {
    checking: '检查中',
    needsVerification: '待验证',
    available: '已就绪',
    needsUserAction: '需要处理',
    unavailable: '不可用',
  },
};

describe('LocalAudioCaptureControl', () => {
  it('prevents changing the local device or capture enablement while STT is active',()=>{
    const container=document.createElement('div');document.body.appendChild(container);
    const root=createRoot(container);roots.push(root);
    act(()=>root.render(<LocalAudioCaptureControl text={TEXT} enabled={true} selectedDeviceId="local" remoteDeviceId={null} devices={[{deviceId:'local',label:'Local mic'}]} deviceSelectionDisabled={true} panelOpen={true} deviceSelectOpen={true}/>));
    expect(document.querySelector<HTMLButtonElement>('[data-testid="local-audio-device-select"]')?.disabled).toBe(true);
    expect(container.querySelector<HTMLButtonElement>('[data-testid="local-audio-capture-toggle"]')?.disabled).toBe(true);
    expect(document.querySelector('[data-device-option]')).toBeNull();
  });
  it('renders the device panel above and outside the clipped application lane', () => {
    const clippingLane = document.createElement('div');
    clippingLane.style.overflow = 'auto';
    const container = document.createElement('div');
    clippingLane.appendChild(container);
    document.body.appendChild(clippingLane);
    const root = createRoot(container);
    roots.push(root);

    act(() => {
      root.render(
        <LocalAudioCaptureControl
          text={TEXT}
          enabled={false}
          selectedDeviceId={null}
          remoteDeviceId={null}
          devices={[{ deviceId: 'local-device', label: 'Local mic' }]}
        />
      );
    });

    const panel = document.body.querySelector<HTMLElement>(
      '[data-testid="local-audio-device-panel"]'
    );
    expect(panel).not.toBeNull();
    expect(clippingLane.contains(panel)).toBe(false);
    expect(panel?.className).toContain('fixed');
    expect(panel?.className).toContain('z-[100]');
  });

  it('keeps the hover target continuous between the capture button and device panel', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    act(() => {
      root.render(
        <LocalAudioCaptureControl
          text={TEXT}
          enabled={false}
          selectedDeviceId={null}
          remoteDeviceId={null}
          devices={[{ deviceId: 'local-device', label: 'Local mic' }]}
        />
      );
    });

    const panel = document.body.querySelector<HTMLElement>(
      '[data-testid="local-audio-device-panel"]'
    );
    expect(panel).not.toBeNull();
    expect(panel?.className).toContain('pb-2');
    expect(panel?.className).not.toContain('mb-2');
    expect(
      panel?.firstElementChild?.className
    ).toContain('rounded-md border');
  });

  it('keeps the portal open while moving from the capture button into the panel', () => {
    vi.useFakeTimers();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    act(() => {
      root.render(
        <LocalAudioCaptureControl
          text={TEXT}
          enabled={false}
          selectedDeviceId={null}
          remoteDeviceId={null}
          devices={[{ deviceId: 'local-device', label: 'Local mic' }]}
        />
      );
    });

    const toggle = container.querySelector<HTMLButtonElement>(
      '[data-testid="local-audio-capture-toggle"]'
    );
    const panel = document.body.querySelector<HTMLElement>(
      '[data-testid="local-audio-device-panel"]'
    );
    expect(toggle).not.toBeNull();
    expect(panel?.className).toContain('invisible');

    act(() => {
      toggle?.dispatchEvent(
        new MouseEvent('mouseover', {
          bubbles: true,
          relatedTarget: document.body,
        })
      );
    });
    expect(panel?.className).toContain('opacity-100');

    act(() => {
      toggle?.dispatchEvent(
        new MouseEvent('mouseout', { bubbles: true, relatedTarget: panel })
      );
      panel?.dispatchEvent(
        new MouseEvent('mouseover', { bubbles: true, relatedTarget: toggle })
      );
      vi.advanceTimersByTime(200);
    });
    expect(panel?.className).toContain('opacity-100');

    act(() => {
      panel?.dispatchEvent(
        new MouseEvent('mouseout', {
          bubbles: true,
          relatedTarget: document.body,
        })
      );
      vi.advanceTimersByTime(200);
    });
    expect(panel?.className).toContain('invisible');
  });

  it('keeps the selector empty when no local device preference is saved', () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    roots.push(root);
    act(() => {
      root.render(
        <LocalAudioCaptureControl
          text={TEXT}
          enabled
          selectedDeviceId={null}
          remoteDeviceId="remote-device"
          devices={[
            { deviceId: 'browser-device-id', label: 'MacBook 麦克风' },
          ]}
          onEnabledChange={vi.fn()}
          onDeviceChange={vi.fn()}
        />
      );
    });

    // 无已选设备时触发器显示占位文案。
    const trigger = document.body.querySelector(
      '[data-testid="local-audio-device-select"]'
    );
    expect(trigger).not.toBeNull();
    expect(trigger?.textContent).toContain('请选择本地麦克风');
  });

  it('shows no-device copy only when the browser device list is empty', () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    roots.push(root);
    act(() => {
      root.render(
        <LocalAudioCaptureControl
          text={TEXT}
          enabled
          selectedDeviceId={null}
          remoteDeviceId="remote-device"
          devices={[]}
          onEnabledChange={vi.fn()}
          onDeviceChange={vi.fn()}
        />
      );
    });

    const trigger = document.body.querySelector(
      '[data-testid="local-audio-device-select"]'
    );
    expect(trigger?.textContent).toContain('暂无可用设备');
  });

  it('supports controlled panel and dropdown open for frame-driven demos', () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    roots.push(root);
    const onDeviceChange = vi.fn();
    act(() => {
      root.render(
        <LocalAudioCaptureControl
          text={TEXT}
          enabled
          selectedDeviceId={null}
          remoteDeviceId="remote-device"
          devices={[
            { deviceId: 'remote-device', label: 'Remote mic' },
            { deviceId: 'local-device', label: 'Local mic' },
          ]}
          onEnabledChange={vi.fn()}
          onDeviceChange={onDeviceChange}
          panelOpen
          deviceSelectOpen
        />
      );
    });

    // 受控展开：浮层与下拉直接可见，remote 设备被过滤。
    expect(document.body.querySelector('[role="listbox"]')).not.toBeNull();
    expect(
      document.body.querySelector('[data-device-option="remote-device"]')
    ).toBeNull();
    const localOption = document.body.querySelector<HTMLButtonElement>(
      '[data-device-option="local-device"]'
    );
    expect(localOption).not.toBeNull();

    act(() => {
      localOption?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onDeviceChange).toHaveBeenCalledWith('local-device');
  });

  it('opens the device listbox above the trigger to avoid covering the editor', () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    roots.push(root);
    act(() => {
      root.render(
        <LocalAudioCaptureControl
          text={TEXT}
          enabled
          selectedDeviceId={null}
          remoteDeviceId="remote-device"
          devices={[{ deviceId: 'local-device', label: 'Local mic' }]}
          onEnabledChange={vi.fn()}
          onDeviceChange={vi.fn()}
          panelOpen
          deviceSelectOpen
        />
      );
    });

    // 浮层本身向上弹，下拉列表也必须向左上方展开，不得盖住下方编辑区。
    const listbox = document.body.querySelector('[role="listbox"]');
    expect(listbox?.className).toContain('bottom-full');
    expect(listbox?.className).not.toContain('top-full');
  });

  it('显示己方麦克风权限状态和恢复动作', () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    roots.push(root);
    const onRequestPermission = vi.fn();
    const permission: SttSourcePermissionState = {
      routeId: 'self',
      sourceKind: 'audio_device',
      active: true,
      status: 'needs_user_action',
      rawStatus: 'denied',
      evidence: 'system_status',
      action: 'open_settings',
      resultCode: 'needs_attention',
      checkedAt: 1,
    };
    act(() => {
      root.render(
        <LocalAudioCaptureControl
          text={TEXT}
          enabled
          selectedDeviceId="local-device"
          remoteDeviceId="remote-device"
          devices={[{ deviceId: 'local-device', label: 'Local mic' }]}
          permission={permission}
          onRequestPermission={onRequestPermission}
          panelOpen
        />
      );
    });

    const status = document.body.querySelector(
      '[data-testid="local-audio-permission"]'
    );
    expect(status?.getAttribute('data-permission-status')).toBe(
      'needs_user_action'
    );
    expect(
      status?.querySelector('[data-testid="local-audio-permission-label"]')
        ?.textContent
    ).toBe('需要处理');
    expect(
      status?.querySelector('[data-testid="local-audio-permission-message"]')
        ?.textContent
    ).toBe('需要麦克风权限');
    expect(
      status?.querySelector(
        '[data-testid="local-audio-permission-details-toggle"]'
      )
    ).toBeNull();
    const actionButton = document.body.querySelector(
      '[data-testid="local-audio-permission-action"]'
    ) as HTMLButtonElement | null;
    expect(actionButton).not.toBeNull();
    act(() => {
      actionButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onRequestPermission).toHaveBeenCalledTimes(1);

  });

  it('己方来源正常时不显示权限状态条', () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    roots.push(root);
    const permission: SttSourcePermissionState = {
      routeId: 'self',
      sourceKind: 'audio_device',
      active: true,
      status: 'available',
      rawStatus: 'granted',
      evidence: 'system_status',
      action: 'none',
      resultCode: 'ok',
      checkedAt: 1,
    };
    act(() => {
      root.render(
        <LocalAudioCaptureControl
          text={TEXT}
          enabled
          selectedDeviceId="local-device"
          remoteDeviceId="remote-device"
          devices={[{ deviceId: 'local-device', label: 'Local mic' }]}
          permission={permission}
          panelOpen
        />
      );
    });

    expect(
      document.body.querySelector('[data-testid="local-audio-permission"]')
    ).toBeNull();
  });
});
