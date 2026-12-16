// Presentational view for QuickControls panel.
import {
  AudioLines,
  Blend,
  ChevronsLeft,
  ChevronsRight,
  Pin,
  PinOff,
  RefreshCw,
} from 'lucide-react';

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { DeviceSelect } from 'renderer/shared/ui/primitives';

import './quickControlsAttention.css';

import type { SttSourcePermissionState } from '../../model/sttSourcePermissionModel';
import { SttSourcePermissionStatus } from '../SttSourcePermissionStatus';
import { QUICK_CONTROLS_TEXT } from './QuickControlsModel';

type QuickControlAudioDevice = {
  id: string;
  label: string;
  isActive: boolean;
};

type QuickControlsViewProps = {
  /** 中文：来源操作已由主页面统一入口承载时隐藏重复控件。 */
  hideAudioSource?: boolean;
  /** 中文：常驻右端入口，折叠语音设置时仍保持可见。 */
  trailingControl?: ReactNode;
  /** 中文：折叠时显示的轻量状态说明；有值时显示状态点并提供无障碍描述。 */
  collapsedAttentionLabel?: string;
  audioDevices: QuickControlAudioDevice[];
  opacityPercent: number;
  isAlwaysOnTop: boolean;
  toggleLabel: string;
  pinLabel: string;
  activeDeviceId: string;
  isCollapsed: boolean;
  /** 受控展开设备下拉；未提供时由下拉内部管理。 */
  audioDeviceSelectOpen?: boolean;
  audioDeviceSelectionDisabled?: boolean;
  onAudioDeviceSelect: (id: string) => void;
  onRefreshAudioDevices: () => void;
  onOpacityChange: (value: number) => void;
  onToggleAlwaysOnTop: () => void;
  onToggleCollapsed: () => void;
  /** 中文：对方来源的权限和实际采集能力状态。 */
  sourcePermission?: SttSourcePermissionState;
  /** 中文：请求对方来源权限并在完成后重新检测。 */
  onRequestSourcePermission?: () => void | Promise<void>;
};

export const QuickControlsView = ({
  hideAudioSource = false,
  trailingControl,
  collapsedAttentionLabel,
  audioDevices,
  opacityPercent,
  isAlwaysOnTop,
  toggleLabel,
  pinLabel,
  activeDeviceId,
  isCollapsed,
  audioDeviceSelectOpen,
  audioDeviceSelectionDisabled = false,
  onAudioDeviceSelect,
  onRefreshAudioDevices,
  onOpacityChange,
  onToggleAlwaysOnTop,
  onToggleCollapsed,
  sourcePermission,
  onRequestSourcePermission,
}: QuickControlsViewProps) => {
  const contentRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const attentionDescriptionId = useId();
  const hasAttention = Boolean(collapsedAttentionLabel);
  const previousAttentionRef = useRef(hasAttention);
  const [isAttentionPulseActive, setIsAttentionPulseActive] = useState(false);

  useEffect(() => {
    if (!hasAttention) {
      previousAttentionRef.current = false;
      setIsAttentionPulseActive(false);
      return;
    }
    if (previousAttentionRef.current) return;

    previousAttentionRef.current = true;
    setIsAttentionPulseActive(true);
    const timeoutId = window.setTimeout(() => {
      setIsAttentionPulseActive(false);
    }, 900);
    return () => window.clearTimeout(timeoutId);
  }, [hasAttention]);

  useLayoutEffect(() => {
    if (isCollapsed && contentRef.current?.contains(document.activeElement)) {
      toggleRef.current?.focus();
    }
  }, [isCollapsed]);

  return (
    <div
      className={[
        'app-no-drag absolute right-0 top-6 z-30 inline-grid h-14 items-center',
        'border transition-[grid-template-columns,gap,padding,border-radius,background-color,border-color,box-shadow,backdrop-filter] duration-200 ease-out',
        'motion-reduce:transition-none has-[dialog]:z-70',
        isCollapsed
          ? 'grid-cols-[0fr_auto] gap-0 rounded-l-xl rounded-r-none border-transparent bg-transparent px-0 py-2 shadow-none backdrop-blur-none'
          : 'grid-cols-[minmax(0,1fr)_auto] gap-2 rounded-l-xl rounded-r-none border-border/60 bg-card/70 py-2 pl-2 pr-0 shadow-sm backdrop-blur',
      ].join(' ')}
      data-testid="quick-controls"
      data-product-tour="quick-controls"
      data-collapsed={isCollapsed ? 'true' : 'false'}
    >
      <div
        ref={contentRef}
        aria-hidden={isCollapsed}
        inert={isCollapsed}
        data-testid="quick-controls-content"
        className={[
          'relative min-w-0 transition-[opacity,transform] duration-150 ease-out',
          'motion-reduce:transition-none',
          isCollapsed
            ? 'pointer-events-none translate-x-1 opacity-0'
            : 'translate-x-0 opacity-100',
        ].join(' ')}
      >
        <div className="flex w-max items-center gap-2">
          {!hideAudioSource && (
            <>
              <div
                className="flex items-center gap-2"
                title={
                  audioDeviceSelectionDisabled
                    ? QUICK_CONTROLS_TEXT.tooltip.stopToChangeDevice
                    : QUICK_CONTROLS_TEXT.tooltip.audioSource
                }
              >
                <AudioLines size={16} aria-hidden="true" />
                <DeviceSelect
                  options={audioDevices.map(device => ({
                    id: device.id,
                    label: device.label,
                  }))}
                  value={activeDeviceId || null}
                  onChange={id => {
                    if (!audioDeviceSelectionDisabled) onAudioDeviceSelect(id);
                  }}
                  ariaLabel={QUICK_CONTROLS_TEXT.aria.audioSource}
                  open={
                    audioDeviceSelectionDisabled ? false : audioDeviceSelectOpen
                  }
                  disabled={audioDeviceSelectionDisabled}
                  testId="audio-device-select"
                  className="w-40"
                />
                <button
                  type="button"
                  onClick={onRefreshAudioDevices}
                  title={QUICK_CONTROLS_TEXT.tooltip.audioRefresh}
                  aria-label={QUICK_CONTROLS_TEXT.aria.audioRefresh}
                  className={[
                    'rounded-md border border-border/60 bg-muted/20 p-2 text-foreground',
                    'transition hover:bg-muted/40 focus:outline-none focus:ring-1',
                    'focus:ring-foreground/40 active:bg-muted/50',
                  ].join(' ')}
                >
                  <RefreshCw size={14} aria-hidden="true" />
                </button>
              </div>
              {sourcePermission ? (
                <SttSourcePermissionStatus
                  state={sourcePermission}
                  copy={QUICK_CONTROLS_TEXT.permission}
                  testId="quick-controls-source-permission"
                  onAction={onRequestSourcePermission}
                />
              ) : null}
            </>
          )}
          <div
            className="flex items-center gap-2"
            title={QUICK_CONTROLS_TEXT.tooltip.transparency}
          >
            <Blend size={16} aria-hidden="true" />
            <input
              type="range"
              min={60}
              max={100}
              step={1}
              value={opacityPercent}
              onChange={event => onOpacityChange(Number(event.target.value))}
              className="h-4 w-24"
              aria-label={QUICK_CONTROLS_TEXT.aria.transparency}
              data-testid="opacity-slider"
            />
          </div>
          <button
            type="button"
            onClick={onToggleAlwaysOnTop}
            title={QUICK_CONTROLS_TEXT.tooltip.pin}
            aria-label={pinLabel}
            data-testid="always-on-top-toggle"
            className={[
              'rounded-md border border-border/60 bg-muted/20 p-2 text-foreground',
              'transition hover:bg-muted/40 focus:outline-none focus:ring-1',
              'focus:ring-foreground/40 active:bg-muted/50',
            ].join(' ')}
          >
            {isAlwaysOnTop ? (
              <Pin size={16} aria-hidden="true" />
            ) : (
              <PinOff size={16} aria-hidden="true" />
            )}
          </button>
          {trailingControl}
        </div>
      </div>
      <button
        ref={toggleRef}
        type="button"
        data-testid="quick-controls-toggle"
        data-product-tour="quick-controls-toggle"
        onClick={onToggleCollapsed}
        aria-label={toggleLabel}
        aria-describedby={
          isCollapsed && hasAttention ? attentionDescriptionId : undefined
        }
        aria-expanded={!isCollapsed}
        title={
          isCollapsed && hasAttention ? collapsedAttentionLabel : undefined
        }
        className={[
          'group/toggle relative grid h-9 w-9 shrink-0 place-items-center border-0 bg-transparent p-0',
          'focus:outline-none focus-visible:ring-1 focus-visible:ring-foreground/40',
        ].join(' ')}
      >
        <span
          data-testid="quick-controls-toggle-face"
          aria-hidden="true"
          className={[
            'absolute right-0 top-1/2 grid -translate-y-1/2 place-items-center overflow-hidden',
            'transition-[width,height,background-color,color] duration-150 ease-out motion-reduce:transition-none',
            isCollapsed
              ? 'h-7 w-6 rounded-l-lg rounded-r-none border-0 bg-muted/10 text-muted-foreground group-hover/toggle:h-8 group-hover/toggle:w-8 group-focus-visible/toggle:h-8 group-focus-visible/toggle:w-8 group-active/toggle:h-8 group-active/toggle:w-8 group-hover/toggle:bg-muted/30 group-active/toggle:bg-muted/40'
              : 'h-8 w-8 rounded-md border border-border/60 bg-muted/20 text-foreground group-hover/toggle:bg-muted/40 group-active/toggle:bg-muted/50',
          ].join(' ')}
        >
          {isCollapsed ? (
            <ChevronsLeft size={16} />
          ) : (
            <ChevronsRight size={16} />
          )}
        </span>
        {isCollapsed && hasAttention ? (
          <>
            <span
              id={attentionDescriptionId}
              className="sr-only"
              data-testid="quick-controls-attention-description"
            >
              {collapsedAttentionLabel}
            </span>
            <span
              aria-hidden="true"
              data-testid="quick-controls-attention"
              data-attention-pulse={isAttentionPulseActive ? 'true' : 'false'}
              className="quick-controls-attention pointer-events-none absolute right-1 top-1 z-10 h-1.5 w-1.5 rounded-full bg-[var(--ui-action)]"
            />
          </>
        ) : null}
      </button>
    </div>
  );
};
