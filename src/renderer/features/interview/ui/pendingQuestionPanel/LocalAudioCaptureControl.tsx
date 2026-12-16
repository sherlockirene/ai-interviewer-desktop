import { Mic2 } from 'lucide-react';
import {
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { SttSourcePermissionStatus } from 'renderer/features/stt';
import type {
  SttSourcePermissionState,
  SttSourcePermissionStatusLabels,
} from 'renderer/features/stt/model/sttSourcePermissionModel';
import { QUICK_CONTROLS_TEXT } from 'renderer/features/stt/ui/quickControls/QuickControlsModel';
// LocalAudioCaptureControl arms optional local audio capture for the next STT Start.
import { DeviceSelect } from 'renderer/shared/ui/primitives';
import { ThemePortalHostContext } from 'renderer/shared/ui/theme/themePortalHost';

/** 可选己方音频输入设备；来自系统输入设备枚举。 */
export type LocalAudioDeviceOption = {
  /** 音频设备唯一 ID。 */
  deviceId: string;
  /** 展示给用户看的设备名称。 */
  label: string;
  /** 中文：输入设备所属分组，可能为空。 */
  groupId?: string;
};

export interface LocalAudioCaptureControlText {
  localAudioCaptureLabel: string;
  localAudioDeviceLabel: string;
  /** 存在可选设备但用户尚未明确选择时的占位文案。 */
  localAudioSelectDeviceLabel: string;
  /** 浏览器没有枚举到任何可选设备时的空状态文案。 */
  localAudioNoDeviceLabel: string;
  /** 中文：来源权限检查中的状态文案。 */
  localAudioPermissionChecking: string;
  /** 中文：来源权限已确认可用的状态文案。 */
  localAudioPermissionReady: string;
  /** 中文：己方来源缺少麦克风权限的状态文案。 */
  localAudioPermissionRequired: string;
  /** 中文：己方来源不可用的状态文案。 */
  localAudioPermissionUnavailable: string;
  /** 中文：请求尚未决定的麦克风权限。 */
  localAudioPermissionRequest: string;
  /** 中文：打开系统设置处理麦克风权限。 */
  localAudioPermissionOpenSettings: string;
  /** 中文：重新检测己方来源能力。 */
  localAudioPermissionRetry: string;
  /** 中文：改选其他己方音频来源。 */
  localAudioPermissionSwitchSource: string;
  /** 中文：己方来源权限状态的短标签。 */
  localAudioPermissionStatusLabels: SttSourcePermissionStatusLabels;
}

export interface LocalAudioCaptureControlProps {
  text: LocalAudioCaptureControlText;
  enabled: boolean;
  selectedDeviceId: string | null;
  remoteDeviceId: string | null;
  devices: LocalAudioDeviceOption[];
  onEnabledChange?: (enabled: boolean) => void;
  onDeviceChange?: (deviceId: string | null) => void;
  /** 受控强制显示设备浮层；未提供时依赖 hover/focus 展开。 */
  panelOpen?: boolean;
  /** 受控展开设备下拉；未提供时由下拉内部管理。 */
  deviceSelectOpen?: boolean;
  deviceSelectionDisabled?: boolean;
  /** 中文：己方来源的权限和实际采集能力状态。 */
  permission?: SttSourcePermissionState;
  /** 中文：请求己方来源权限并在完成后重新检测。 */
  onRequestPermission?: () => void | Promise<void>;
}

export const LocalAudioCaptureControl = ({
  text,
  enabled,
  selectedDeviceId,
  remoteDeviceId,
  devices,
  onEnabledChange,
  onDeviceChange,
  panelOpen,
  deviceSelectOpen,
  deviceSelectionDisabled = false,
  permission,
  onRequestPermission,
}: LocalAudioCaptureControlProps) => {
  const themePortalHost = useContext(ThemePortalHostContext);
  const portalHost =
    themePortalHost === undefined
      ? typeof document === 'undefined'
        ? null
        : document.body
      : themePortalHost;
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [panelPosition, setPanelPosition] = useState({ left: 8, top: 8 });
  const isPanelOpen = panelOpen === true || hovered || focused;

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };
  const openFromPointer = () => {
    clearCloseTimer();
    setHovered(true);
  };
  const closeAfterPointerLeaves = () => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setHovered(false);
    }, 180);
  };
  const keepOpenForFocus = () => {
    clearCloseTimer();
    setFocused(true);
  };
  const closeIfFocusLeaves = (relatedTarget: EventTarget | null) => {
    const nextTarget = relatedTarget instanceof Node ? relatedTarget : null;
    if (
      nextTarget &&
      (triggerRef.current?.contains(nextTarget) ||
        panelRef.current?.contains(nextTarget))
    ) {
      return;
    }
    setFocused(false);
    closeAfterPointerLeaves();
  };

  useEffect(
    () => () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    },
    []
  );

  useLayoutEffect(() => {
    if (!isPanelOpen) return;

    const updatePanelPosition = () => {
      const trigger = triggerRef.current;
      const panel = panelRef.current;
      if (!trigger || !panel) return;

      const triggerRect = trigger.getBoundingClientRect();
      const panelRect = panel.getBoundingClientRect();
      const viewportWidth =
        document.documentElement.clientWidth || window.innerWidth;
      const viewportHeight =
        document.documentElement.clientHeight || window.innerHeight;
      const maxLeft = Math.max(8, viewportWidth - panelRect.width - 8);
      const left = Math.min(
        maxLeft,
        Math.max(8, triggerRect.right - panelRect.width)
      );
      const aboveTrigger = triggerRect.top - panelRect.height;
      const top =
        aboveTrigger >= 8
          ? aboveTrigger
          : Math.max(
              8,
              Math.min(
                triggerRect.bottom,
                viewportHeight - panelRect.height - 8
              )
            );

      setPanelPosition(previous =>
        previous.left === left && previous.top === top
          ? previous
          : { left, top }
      );
    };

    updatePanelPosition();
    window.addEventListener('resize', updatePanelPosition);
    window.addEventListener('scroll', updatePanelPosition, true);
    return () => {
      window.removeEventListener('resize', updatePanelPosition);
      window.removeEventListener('scroll', updatePanelPosition, true);
    };
  }, [isPanelOpen]);

  const availableDevices = devices.filter(
    device => device.deviceId !== remoteDeviceId
  );
  const effectiveSelectedDeviceId =
    selectedDeviceId &&
    selectedDeviceId !== remoteDeviceId &&
    availableDevices.some(device => device.deviceId === selectedDeviceId)
      ? selectedDeviceId
      : '';
  const permissionCopy = {
    statusLabels: text.localAudioPermissionStatusLabels,
    checking: text.localAudioPermissionChecking,
    ready: text.localAudioPermissionReady,
    microphoneRequired: text.localAudioPermissionRequired,
    systemAudioRequired: text.localAudioPermissionRequired,
    unavailable: text.localAudioPermissionUnavailable,
    request: text.localAudioPermissionRequest,
    openSettings: text.localAudioPermissionOpenSettings,
    retry: text.localAudioPermissionRetry,
    switchSource: text.localAudioPermissionSwitchSource,
  };

  const devicePanel = portalHost
    ? createPortal(
        <div
          ref={panelRef}
          data-testid="local-audio-device-panel"
          aria-hidden={!isPanelOpen}
          onMouseEnter={openFromPointer}
          onMouseLeave={closeAfterPointerLeaves}
          onFocusCapture={keepOpenForFocus}
          onBlurCapture={event => closeIfFocusLeaves(event.relatedTarget)}
          className={[
            'fixed z-[100] w-48 max-w-[calc(100vw-16px)] pb-2',
            'transition-[opacity,visibility] duration-100',
            isPanelOpen
              ? 'visible pointer-events-auto opacity-100'
              : 'invisible pointer-events-none opacity-0',
          ].join(' ')}
          style={{
            left: `${panelPosition.left}px`,
            top: `${panelPosition.top}px`,
          }}
        >
          <div className="rounded-md border border-border/70 bg-[var(--ui-surface-base)] p-2 shadow-lg">
            <span className="mb-1 block text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-primary)]">
              {text.localAudioDeviceLabel}
            </span>
            <div
              title={
                deviceSelectionDisabled
                  ? QUICK_CONTROLS_TEXT.tooltip.stopToChangeDevice
                  : undefined
              }
            >
              <DeviceSelect
                options={availableDevices.map(device => ({
                  id: device.deviceId,
                  label: device.label || device.deviceId,
                }))}
                value={effectiveSelectedDeviceId || null}
                onChange={deviceId => {
                  if (!deviceSelectionDisabled) onDeviceChange?.(deviceId);
                }}
                ariaLabel={text.localAudioDeviceLabel}
                open={deviceSelectionDisabled ? false : deviceSelectOpen}
                disabled={deviceSelectionDisabled}
                placement="top-end"
                placeholder={
                  availableDevices.length > 0
                    ? text.localAudioSelectDeviceLabel
                    : text.localAudioNoDeviceLabel
                }
                testId="local-audio-device-select"
                className="w-full"
              />
            </div>
            {permission ? (
              <SttSourcePermissionStatus
                state={permission}
                copy={permissionCopy}
                testId="local-audio-permission"
                onAction={onRequestPermission}
              />
            ) : null}
          </div>
        </div>,
        portalHost
      )
    : null;

  return (
    <div
      ref={triggerRef}
      className="relative inline-flex items-center"
      onMouseEnter={openFromPointer}
      onMouseLeave={closeAfterPointerLeaves}
      onFocusCapture={keepOpenForFocus}
      onBlurCapture={event => closeIfFocusLeaves(event.relatedTarget)}
    >
      <button
        type="button"
        disabled={deviceSelectionDisabled}
        onClick={() => onEnabledChange?.(!enabled)}
        aria-label={text.localAudioCaptureLabel}
        aria-pressed={enabled}
        title={
          deviceSelectionDisabled
            ? QUICK_CONTROLS_TEXT.tooltip.stopToChangeDevice
            : text.localAudioCaptureLabel
        }
        data-testid="local-audio-capture-toggle"
        className={[
          'inline-flex h-8 w-8 items-center justify-center rounded-full border p-0',
          'transition disabled:cursor-not-allowed disabled:opacity-50',
          enabled
            ? 'border-[var(--ui-border)] bg-[var(--ui-surface-raised)] text-[var(--ui-text-subtle)]'
            : 'border-transparent bg-transparent text-foreground/70 hover:border-border/60 hover:bg-muted/50',
        ].join(' ')}
      >
        <Mic2 size={15} aria-hidden="true" />
      </button>
      {devicePanel}
    </div>
  );
};
