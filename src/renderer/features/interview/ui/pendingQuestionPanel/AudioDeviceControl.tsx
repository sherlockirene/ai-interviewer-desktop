import { compareAudioInputDevices } from 'lib/audio/devices/audioDeviceIdentity';
// 中文：统一展示双方输入电平和设备操作；电平由调用方提供。
import { ChevronDown, RefreshCw } from 'lucide-react';
import {
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { SttSourcePermissionState } from 'renderer/features/stt/model/sttSourcePermissionModel';
import { SttSourcePermissionStatus } from 'renderer/features/stt/ui/SttSourcePermissionStatus';
import { QUICK_CONTROLS_TEXT } from 'renderer/features/stt/ui/quickControls/QuickControlsModel';
import { DeviceSelect } from 'renderer/shared/ui/primitives';
import { ThemePortalHostContext } from 'renderer/shared/ui/theme/themePortalHost';
import { AudioLevelMeter } from './AudioLevelMeter';

/** 中文：统一音频控件的数据和动作；不依赖具体 STT 服务。 */
export interface AudioDeviceControlProps {
  /** 中文：对方和己方采集得到的归一化电平。 */
  remoteLevel: number;
  localLevel: number;
  /** 中文：STT 当前是否采集中及己方音频是否启用。 */
  listening: boolean;
  localEnabled: boolean;
  /** 中文：可选对方和己方设备。 */
  remoteDevices: {
    id: string;
    label: string;
    isActive: boolean;
    groupId?: string;
  }[];
  localDevices: { deviceId: string; label: string; groupId?: string }[];
  /** 中文：双方当前选择的设备，system 表示系统音频。 */
  remoteDeviceId: string | null;
  localDeviceId: string | null;
  /** 中文：采集或切换期间锁定会改变来源的操作。 */
  locked: boolean;
  /** 中文：对方和己方来源权限状态及恢复动作。 */
  remotePermission?: SttSourcePermissionState;
  localPermission?: SttSourcePermissionState;
  onRemotePermission?: () => void | Promise<void>;
  onLocalPermission?: () => void | Promise<void>;
  /** 中文：设备刷新、选择以及己方采集开关。 */
  onRemoteDeviceChange: (id: string) => void;
  onLocalDeviceChange: (id: string | null) => void;
  onRefresh: () => void;
  onLocalEnabledChange: (enabled: boolean) => void;
}

export function AudioDeviceControl(props: AudioDeviceControlProps) {
  const { t } = useTranslation('interview');
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ left: 8, top: 8 });
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const themeHost = useContext(ThemePortalHostContext);
  const host =
    themeHost === undefined
      ? typeof document === 'undefined'
        ? null
        : document.body
      : themeHost;
  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      const rect = trigger.current?.getBoundingClientRect();
      const box = panel.current?.getBoundingClientRect();
      if (!rect || !box) return;
      setPosition({
        left: Math.max(
          8,
          Math.min(rect.left, window.innerWidth - box.width - 8)
        ),
        top: Math.max(8, rect.top - box.height - 8),
      });
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (
        !trigger.current?.contains(event.target as Node) &&
        !panel.current?.contains(event.target as Node)
      )
        setOpen(false);
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);
  const identities = props.localDevices;
  const conflict =
    props.localEnabled &&
    compareAudioInputDevices(
      props.remoteDeviceId,
      props.localDeviceId,
      identities
    ) === 'same';
  const deviceLabel = (id: string, label: string) =>
    id === 'default'
      ? `${t('audioDeviceControl.systemDefault')} · ${label.replace(/^Default\s*-\s*/i, '')}`
      : label;
  // 中文：仅在默认别名与唯一实体设备分组一致时合并，保留旧的默认选择语义。
  const defaultGroup = identities.find(
    device => device.deviceId === 'default'
  )?.groupId;
  const defaultMatches = defaultGroup
    ? identities.filter(
        device =>
          device.deviceId !== 'default' && device.groupId === defaultGroup
      )
    : [];
  const defaultPhysicalId =
    defaultMatches.length === 1 ? defaultMatches[0]?.deviceId : undefined;
  const showDistinctDevice = (id: string, selectedId: string | null) => {
    if (!defaultPhysicalId) return true;
    return selectedId === 'default'
      ? id !== defaultPhysicalId
      : id !== 'default';
  };
  const localOptions = props.localDevices
    .filter(device => showDistinctDevice(device.deviceId, props.localDeviceId))
    .map(device => ({
      id: device.deviceId,
      label: deviceLabel(device.deviceId, device.label || device.deviceId),
      disabled:
        compareAudioInputDevices(
          props.remoteDeviceId,
          device.deviceId,
          identities
        ) === 'same',
      disabledReason: t('audioDeviceControl.usedByRemote'),
    }));
  const remoteOptions = props.remoteDevices
    .filter(device => showDistinctDevice(device.id, props.remoteDeviceId))
    .map(device => ({
      ...device,
      label: deviceLabel(device.id, device.label),
      disabled:
        props.localEnabled &&
        compareAudioInputDevices(device.id, props.localDeviceId, identities) ===
          'same',
      disabledReason: t('audioDeviceControl.usedByLocal'),
    }));
  const selectedLocal = localOptions.some(
    device => device.id === props.localDeviceId
  )
    ? props.localDeviceId
    : null;
  const copy = QUICK_CONTROLS_TEXT.permission;
  const needsAttention = [
    props.remotePermission,
    props.localEnabled ? props.localPermission : undefined,
  ].some(
    state =>
      state?.active &&
      (state.status === 'needs_user_action' || state.status === 'unavailable')
  );
  return (
    <>
      <button
        ref={trigger}
        type="button"
        data-testid="audio-devices-toggle"
        aria-label={
          needsAttention
            ? `${t('audioDeviceControl.title')}: ${t('audioDeviceControl.attention')}`
            : t('audioDeviceControl.title')
        }
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="inline-flex items-center gap-2 rounded-full border border-border/60 bg-[var(--ui-surface-raised)] px-2 py-1 text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-secondary)] hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--ui-action)]"
      >
        <span>{t('audioDeviceControl.remote')}</span>
        <AudioLevelMeter
          label={t('audioDeviceControl.remoteLevel')}
          testId="remote-audio-meter"
          level={props.remoteLevel}
          enabled={props.listening}
        />
        <span>{t('audioDeviceControl.local')}</span>
        {props.localEnabled ? (
          <AudioLevelMeter
            label={t('audioDeviceControl.localLevel')}
            testId="local-audio-meter"
            level={props.localLevel}
            enabled={props.listening}
          />
        ) : (
          <span>{t('audioDeviceControl.off')}</span>
        )}
        {needsAttention && (
          <span
            data-testid="audio-source-attention"
            title={t('audioDeviceControl.attention')}
            className="h-1.5 w-1.5 rounded-full bg-[var(--ui-status-warning)]"
          />
        )}
        <ChevronDown size={12} aria-hidden />
      </button>
      {open &&
        host &&
        createPortal(
          <div
            ref={panel}
            data-testid="audio-devices-panel"
            className="fixed z-[100] grid w-60 max-w-[calc(100vw-16px)] gap-2.5 rounded-md border border-border/70 p-3 text-[length:var(--ui-font-size-11px)] text-foreground shadow-[var(--ui-panel-shadow)] backdrop-blur-md"
            style={{
              ...position,
              backgroundColor:
                'color-mix(in srgb, var(--ui-surface-sidebar) 90%, transparent)',
            }}
          >
            {conflict && (
              <output
                data-testid="audio-device-conflict"
                className="text-[var(--ui-status-warning)]"
              >
                {t('audioDeviceControl.conflict')}
              </output>
            )}
            <div className="flex items-center justify-between font-medium">
              <span>{t('audioDeviceControl.title')}</span>
              <button
                type="button"
                data-testid="audio-devices-refresh"
                aria-label={t('audioDeviceControl.refresh')}
                title={t('audioDeviceControl.refresh')}
                onClick={props.onRefresh}
                className="rounded p-1 text-muted-foreground hover:bg-muted/40 hover:text-foreground"
              >
                <RefreshCw size={14} aria-hidden />
              </button>
            </div>
            <div className="grid gap-1">
              <div className="flex items-center justify-between gap-2">
                <span>{t('audioDeviceControl.remoteAudio')}</span>
                <DeviceSelect
                  testId="audio-device-select"
                  className="w-32"
                  ariaLabel={t('audioDeviceControl.remoteAudio')}
                  value={props.remoteDeviceId ?? 'system'}
                  options={remoteOptions}
                  onChange={props.onRemoteDeviceChange}
                  disabled={props.locked}
                  placement="top-end"
                />
              </div>
              {props.remotePermission && (
                <SttSourcePermissionStatus
                  state={props.remotePermission}
                  testId="audio-devices-remote-permission"
                  copy={copy}
                  onAction={props.onRemotePermission}
                />
              )}
            </div>
            <div className="flex items-center justify-between">
              <span>{t('audioDeviceControl.localAudio')}</span>
              <button
                type="button"
                role="switch"
                aria-label={t('audioDeviceControl.localAudio')}
                aria-checked={props.localEnabled}
                disabled={props.locked}
                title={
                  props.locked
                    ? QUICK_CONTROLS_TEXT.tooltip.stopToChangeDevice
                    : undefined
                }
                onClick={() => props.onLocalEnabledChange(!props.localEnabled)}
                className="relative h-5 w-9 rounded-full border border-border/60 bg-[var(--ui-control-track)] transition-colors disabled:opacity-50 aria-checked:bg-[var(--ui-action)]"
              >
                <span
                  className="absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full bg-[var(--ui-control-thumb)] transition-transform"
                  style={{
                    transform: props.localEnabled
                      ? 'translateX(16px)'
                      : undefined,
                  }}
                />
              </button>
            </div>
            {props.localEnabled && (
              <div className="grid gap-1">
                <div className="flex items-center justify-between gap-2">
                  <span>{t('audioDeviceControl.inputDevice')}</span>
                  <DeviceSelect
                    testId="local-audio-device-select"
                    className="w-32"
                    ariaLabel={t('audioDeviceControl.inputDevice')}
                    value={selectedLocal}
                    options={localOptions}
                    onChange={props.onLocalDeviceChange}
                    placeholder={t('audioDeviceControl.selectDevice')}
                    disabled={props.locked}
                    placement="top-end"
                  />
                </div>
                {props.localPermission && (
                  <SttSourcePermissionStatus
                    state={props.localPermission}
                    testId="audio-devices-local-permission"
                    copy={copy}
                    onAction={props.onLocalPermission}
                  />
                )}
              </div>
            )}
          </div>,
          host
        )}
    </>
  );
}
