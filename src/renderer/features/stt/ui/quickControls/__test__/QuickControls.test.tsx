// @vitest-environment jsdom
// Tests for QuickControls behavior and accessibility.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

import { QuickControls, QUICK_CONTROLS_TEXT } from 'renderer/features/stt';
import type { SttSourcePermissionState } from 'renderer/features/stt/model/sttSourcePermissionModel';

const mountedRoots: ReturnType<typeof createRoot>[] = [];

it('hides the source controls when the main page uses the unified audio entry', () => {
  const { container } = renderControls({ hideAudioSource: true });
  expect(container.querySelector('[data-testid="audio-device-select"]')).toBeNull();
  expect(container.querySelector('[aria-label="Refresh audio devices"]')).toBeNull();
});

it('keeps the audio source selector closed and disabled while STT is active',()=>{
  const {container}=renderControls({audioDeviceSelectionDisabled:true,audioDeviceSelectOpen:true});
  expect(container.querySelector<HTMLButtonElement>('[data-testid="audio-device-select"]')?.disabled).toBe(true);
  expect(document.querySelector('[data-device-option]')).toBeNull();
});

it.each([false, true])(
  'keeps the existing toggle rightmost and folds notifications with the panel when collapsed=%s',
  isCollapsed => {
    const { container } = renderControls({
      isCollapsed,
      trailingControl: <button data-testid="inbox-slot">通知</button>,
    });
    const panel = container.querySelector('[data-testid="quick-controls"]')!;
    const content = container.querySelector(
      '[data-testid="quick-controls-content"]'
    )!;
    const toggle = container.querySelector(
      '[data-testid="quick-controls-toggle"]'
    )!;
    const toggleFace = container.querySelector(
      '[data-testid="quick-controls-toggle-face"]'
    )!;
    expect(panel.lastElementChild).toBe(toggle);
    expect(content.querySelector('[data-testid="inbox-slot"]')).not.toBeNull();
    expect(content.getAttribute('aria-hidden')).toBe(String(isCollapsed));
    expect(content.hasAttribute('inert')).toBe(isCollapsed);
    expect(toggle.getAttribute('aria-expanded')).toBe(String(!isCollapsed));
    const panelClasses = panel.className.split(/\s+/);
    const toggleClasses = toggle.className.split(/\s+/);
    const toggleFaceClasses = toggleFace.className.split(/\s+/);
    expect(panelClasses).toContain('right-0');
    expect(panelClasses).toContain('top-6');
    expect(panelClasses).toContain('h-14');
    expect(panelClasses).toContain(isCollapsed ? 'px-0' : 'pl-2');
    expect(panelClasses).toContain(isCollapsed ? 'py-2' : 'pr-0');
    expect(panelClasses).toContain('py-2');
    expect(toggleClasses).toContain('h-9');
    expect(toggleClasses).toContain('w-9');
    if (isCollapsed) {
      expect(toggleClasses).toContain('border-0');
      expect(toggleClasses).not.toContain('border');
      expect(toggleFaceClasses).toContain('h-7');
      expect(toggleFaceClasses).toContain('w-6');
      expect(toggleFaceClasses).toContain('group-hover/toggle:h-8');
      expect(toggleFaceClasses).toContain('group-hover/toggle:w-8');
      expect(toggleFaceClasses).toContain('group-focus-visible/toggle:h-8');
      expect(toggleFaceClasses).toContain('group-focus-visible/toggle:w-8');
      expect(toggleFaceClasses).toContain('border-0');
      expect(toggleFaceClasses).not.toContain('border');
      expect(toggleFaceClasses).toContain(
        'transition-[width,height,background-color,color]'
      );
      expect(panelClasses).toContain('bg-transparent');
      expect(panelClasses).toContain('shadow-none');
      expect(panelClasses).toContain('backdrop-blur-none');
    } else {
      expect(toggleFaceClasses).toContain('h-8');
      expect(toggleFaceClasses).toContain('w-8');
      expect(toggleFaceClasses).toContain('border');
      expect(toggleFaceClasses).toContain('border-border/60');
      expect(panelClasses).toContain('bg-card/70');
      expect(panelClasses).toContain('shadow-sm');
      expect(panelClasses).toContain('backdrop-blur');
    }
    expect(panel.className).toContain('motion-reduce:transition-none');
    expect(panel.className).toContain('has-[dialog]:z-70');
    expect(panel.className).toContain('z-30');
  }
);

const renderControls = (
  props: Partial<React.ComponentProps<typeof QuickControls>> = {}
) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mountedRoots.push(root);
  const onAudioDeviceSelect = vi.fn();
  const onRefreshAudioDevices = vi.fn();
  const onOpacityChange = vi.fn();
  const onToggleAlwaysOnTop = vi.fn();
  const onRequestSourcePermission = vi.fn();

  const renderWithProps = (
    nextProps: Partial<React.ComponentProps<typeof QuickControls>> = props
  ) => {
    act(() => {
      root.render(
        <QuickControls
          audioDevices={[
            { id: 'system', label: 'System', isActive: true },
            { id: 'mic', label: 'Mic', isActive: false },
          ]}
          opacityPercent={85}
          isAlwaysOnTop={false}
          onAudioDeviceSelect={onAudioDeviceSelect}
          onRefreshAudioDevices={onRefreshAudioDevices}
          onOpacityChange={onOpacityChange}
          onToggleAlwaysOnTop={onToggleAlwaysOnTop}
          onRequestSourcePermission={onRequestSourcePermission}
          {...nextProps}
        />
      );
    });
  };
  renderWithProps();

  return {
    container,
    rerender: renderWithProps,
    onAudioDeviceSelect,
    onRefreshAudioDevices,
    onOpacityChange,
    onToggleAlwaysOnTop,
    onRequestSourcePermission,
  };
};

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
  vi.useRealTimers();
});

const setNativeValue = (
  element: HTMLInputElement,
  value: string
) => {
  const { set } =
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value'
    ) ?? {};
  if (!set) {
    throw new Error('Input value setter not found');
  }
  set.call(element, value);
};

const queryButtonByLabel = (
  container: HTMLElement,
  label: string
) =>
  container.querySelector(
    `button[aria-label="${label}"]`
  ) as HTMLButtonElement | null;

describe('QuickControls', () => {
  it('shows a quiet unread marker only while collapsed and pulses on arrival', () => {
    vi.useFakeTimers();
    const { container, rerender } = renderControls({ isCollapsed: true });
    const toggle = container.querySelector(
      '[data-testid="quick-controls-toggle"]'
    ) as HTMLButtonElement;
    const attention = (label?: string) => ({
      collapsedAttentionLabel: label,
    });

    rerender({ isCollapsed: true, ...attention('3 条未读通知') });

    const marker = container.querySelector(
      '[data-testid="quick-controls-attention"]'
    );
    expect(marker).not.toBeNull();
    expect(marker?.getAttribute('aria-hidden')).toBe('true');
    expect(marker?.getAttribute('data-attention-pulse')).toBe('true');
    expect(toggle.title).toBe('3 条未读通知');
    const descriptionId = toggle.getAttribute('aria-describedby');
    expect(descriptionId).not.toBeNull();
    expect(document.getElementById(descriptionId ?? '')?.textContent).toBe(
      '3 条未读通知'
    );

    rerender({ isCollapsed: true, ...attention('4 条未读通知') });
    expect(marker?.getAttribute('data-attention-pulse')).toBe('true');

    act(() => {
      vi.advanceTimersByTime(900);
    });
    expect(marker?.getAttribute('data-attention-pulse')).toBe('false');

    rerender({ isCollapsed: false, ...attention('4 条未读通知') });
    expect(
      container.querySelector('[data-testid="quick-controls-attention"]')
    ).toBeNull();

    rerender({ isCollapsed: false, ...attention() });
    rerender({ isCollapsed: true, ...attention('4 条未读通知') });
    expect(
      container
        .querySelector('[data-testid="quick-controls-attention"]')
        ?.getAttribute('data-attention-pulse')
    ).toBe('true');
  });

  it('toggles collapse state and icons', async () => {
    const { container } = renderControls();
    const toggleButton = queryButtonByLabel(
      container,
      QUICK_CONTROLS_TEXT.aria.toggleCollapse
    );
    if (!toggleButton) {
      throw new Error('Toggle button not found');
    }
    expect(toggleButton.querySelector('svg')).not.toBeNull();

    await act(async () => {
      toggleButton.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });

    const collapsedToggle = queryButtonByLabel(
      container,
      QUICK_CONTROLS_TEXT.aria.toggleExpand
    );
    if (!collapsedToggle) {
      throw new Error('Collapsed toggle button not found');
    }
    expect(collapsedToggle.querySelector('svg')).not.toBeNull();
    const hiddenContent = container.querySelector(
      '[data-testid="quick-controls-content"]'
    );
    expect(hiddenContent?.getAttribute('aria-hidden')).toBe('true');
    expect(hiddenContent?.hasAttribute('inert')).toBe(true);
  });

  it('moves focus to the existing toggle if controls are collapsed programmatically', () => {
    const inboxSlot = <button data-testid="inbox-slot">通知</button>;
    const { container, rerender } = renderControls({
      trailingControl: inboxSlot,
    });
    const inboxButton = container.querySelector(
      '[data-testid="inbox-slot"]'
    ) as HTMLButtonElement;
    inboxButton.focus();

    rerender({ isCollapsed: true, trailingControl: inboxSlot });

    expect(document.activeElement).toBe(
      container.querySelector('[data-testid="quick-controls-toggle"]')
    );
  });

  it('uses controlled collapsed state when provided', async () => {
    const onCollapsedChange = vi.fn();
    const { container } = renderControls({
      isCollapsed: true,
      onCollapsedChange,
    });

    const root = container.querySelector('[data-testid="quick-controls"]');
    expect(root?.getAttribute('data-collapsed')).toBe('true');
    const toggleButton = container.querySelector(
      '[data-testid="quick-controls-toggle"]'
    ) as HTMLButtonElement | null;
    if (!toggleButton) {
      throw new Error('Quick controls toggle not found');
    }

    await act(async () => {
      toggleButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(onCollapsedChange).toHaveBeenCalledWith(false);
    expect(container.querySelector('[data-testid="quick-controls"]')).not.toBeNull();
  });

  it('wires audio, opacity, and pin controls', async () => {
    const {
      container,
      onAudioDeviceSelect,
      onRefreshAudioDevices,
      onOpacityChange,
      onToggleAlwaysOnTop,
    } = renderControls();

    // 自定义下拉：点击触发器展开，再点选项完成选择。
    const trigger = container.querySelector(
      '[data-testid="audio-device-select"]'
    ) as HTMLButtonElement | null;
    if (!trigger) {
      throw new Error('Audio select trigger not found');
    }
    await act(async () => {
      trigger.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const option = container.querySelector(
      '[data-device-option="mic"]'
    ) as HTMLButtonElement | null;
    if (!option) {
      throw new Error('Audio device option not found');
    }
    await act(async () => {
      option.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onAudioDeviceSelect).toHaveBeenCalledWith('mic');

    const refreshButton = queryButtonByLabel(
      container,
      QUICK_CONTROLS_TEXT.aria.audioRefresh
    );
    if (!refreshButton) {
      throw new Error('Refresh button not found');
    }
    await act(async () => {
      refreshButton.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });
    expect(onRefreshAudioDevices).toHaveBeenCalled();

    const slider = container.querySelector('input[type="range"]');
    if (!slider) {
      throw new Error('Opacity slider not found');
    }
    await act(async () => {
      setNativeValue(slider as HTMLInputElement, '70');
      slider.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(onOpacityChange).toHaveBeenCalledWith(70);

    const pinButton = queryButtonByLabel(
      container,
      QUICK_CONTROLS_TEXT.aria.pinOff
    );
    if (!pinButton) {
      throw new Error('Pin button not found');
    }
    await act(async () => {
      pinButton.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      );
    });
    expect(onToggleAlwaysOnTop).toHaveBeenCalled();

    const sttButton = queryButtonByLabel(container, QUICK_CONTROLS_TEXT.aria.sttStart);
    expect(sttButton).toBeNull();
  });

  it('renders correct pin icon state and no STT icon in quick controls', () => {
    const { container, onToggleAlwaysOnTop } = renderControls({
      isAlwaysOnTop: true,
      onToggleAlwaysOnTop: vi.fn(),
    });

    const pinButton = queryButtonByLabel(
      container,
      QUICK_CONTROLS_TEXT.aria.pinOn
    );
    if (!pinButton) {
      throw new Error('Pinned button not found');
    }
    expect(pinButton.querySelector('svg')).not.toBeNull();

    const sttButton = queryButtonByLabel(container, QUICK_CONTROLS_TEXT.aria.sttStop);
    expect(sttButton).toBeNull();
    expect(onToggleAlwaysOnTop).not.toHaveBeenCalled();
  });

  it('renders the device listbox when audioDeviceSelectOpen is controlled', () => {
    // 受控展开：无需交互即渲染弹层（宣传片帧驱动展示选择过程）。
    const { container } = renderControls({ audioDeviceSelectOpen: true });

    expect(container.querySelector('[role="listbox"]')).not.toBeNull();
    expect(
      container.querySelector('[data-device-option="mic"]')
    ).not.toBeNull();
  });

  it('supports keyboard focus', () => {
    const { container } = renderControls();
    const toggleButton = queryButtonByLabel(
      container,
      QUICK_CONTROLS_TEXT.aria.toggleCollapse
    );
    if (!toggleButton) {
      throw new Error('Toggle button not found');
    }
    toggleButton.focus();
    expect(document.activeElement).toBe(toggleButton);
  });

  it('does not render legacy commit controls in quick controls', async () => {
    const { container } = renderControls();

    const commitButton = queryButtonByLabel(
      container,
      QUICK_CONTROLS_TEXT.aria.sttCommit
    );
    expect(commitButton).toBeNull();
    const levelBar = container.querySelector('[aria-label="STT audio level"]');
    expect(levelBar).toBeNull();
    const progressBar = container.querySelector(
      '[aria-label="STT window progress"]'
    );
    expect(progressBar).toBeNull();
  });

  it('keeps no commit button while STT is capturing', () => {
    const { container } = renderControls();
    const commitButton = queryButtonByLabel(
      container,
      QUICK_CONTROLS_TEXT.aria.sttCommit
    );
    expect(commitButton).toBeNull();
  });

  it('显示对方来源自己的系统音频权限状态和恢复动作', async () => {
    const sourcePermission: SttSourcePermissionState = {
      routeId: 'other',
      sourceKind: 'system_audio',
      active: true,
      status: 'needs_user_action',
      rawStatus: 'denied',
      evidence: 'active_probe',
      action: 'open_settings',
      resultCode: 'needs_attention',
      checkedAt: 1,
    };
    const { container, onRequestSourcePermission } = renderControls({
      sourcePermission,
    });

    const status = container.querySelector(
      '[data-testid="quick-controls-source-permission"]'
    );
    expect(status?.getAttribute('data-permission-status')).toBe(
      'needs_user_action'
    );
    expect(
      status?.querySelector('[data-testid="quick-controls-source-permission-label"]')
        ?.textContent
    ).toBe('Action required');
    expect(
      status?.querySelector(
        '[data-testid="quick-controls-source-permission-message"]'
      )?.textContent
    ).toContain('Screen recording');
    expect(
      status?.querySelector(
        '[data-testid="quick-controls-source-permission-details-toggle"]'
      )
    ).toBeNull();

    const actionButton = container.querySelector(
      '[data-testid="quick-controls-source-permission-action"]'
    ) as HTMLButtonElement | null;
    expect(actionButton).not.toBeNull();
    await act(async () => {
      actionButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onRequestSourcePermission).toHaveBeenCalledTimes(1);

  });

  it('系统权限已授权但来源未验证时不展示提示，交给 STT Start 验证真实来源', () => {
    const sourcePermission: SttSourcePermissionState = {
      routeId: 'other',
      sourceKind: 'system_audio',
      active: true,
      status: 'needs_verification',
      rawStatus: 'granted',
      evidence: 'system_status',
      action: 'retry',
      resultCode: 'ok',
      checkedAt: 1,
    };
    const { container, onRequestSourcePermission } = renderControls({
      sourcePermission,
    });

    expect(
      container.querySelector('[data-testid="quick-controls-source-permission"]')
    ).toBeNull();
    expect(onRequestSourcePermission).not.toHaveBeenCalled();
  });

  it('来源不可用且只能更换来源时不显示无效的授权按钮', () => {
    const sourcePermission: SttSourcePermissionState = {
      routeId: 'other',
      sourceKind: 'system_audio',
      active: true,
      status: 'unavailable',
      rawStatus: 'unavailable',
      evidence: 'active_probe',
      action: 'switch_source',
      resultCode: 'unsupported_platform',
      checkedAt: 1,
    };
    const { container, onRequestSourcePermission } = renderControls({
      sourcePermission,
    });

    expect(
      container.querySelector(
        '[data-testid="quick-controls-source-permission-action"]'
      )
    ).toBeNull();
    expect(onRequestSourcePermission).not.toHaveBeenCalled();
  });

  it('对方来源正常时不显示权限状态条', () => {
    const sourcePermission: SttSourcePermissionState = {
      routeId: 'other',
      sourceKind: 'system_audio',
      active: true,
      status: 'available',
      rawStatus: 'granted',
      evidence: 'active_probe',
      action: 'none',
      resultCode: 'ok',
      checkedAt: 1,
    };

    const { container } = renderControls({ sourcePermission });

    expect(
      container.querySelector('[data-testid="quick-controls-source-permission"]')
    ).toBeNull();
  });
});
