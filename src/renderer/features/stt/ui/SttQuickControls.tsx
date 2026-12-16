/*
 * STT quick controls feature component.
 */
import {
  resolveActiveDeviceId,
  resolvePinLabel,
  resolveToggleLabel,
} from './quickControls/QuickControlsModel';
import { QuickControlsView } from './quickControls/QuickControlsView';
import { useQuickControlActions } from './quickControls/useQuickControlActions';

import type { QuickControlsProps } from '../types/QuickControls.types';

export { QUICK_CONTROLS_TEXT } from './quickControls/QuickControlsModel';
export type { QuickControlsProps } from '../types/QuickControls.types';

export function QuickControls({
  hideAudioSource,
  trailingControl,
  collapsedAttentionLabel,
  audioDevices,
  opacityPercent,
  isAlwaysOnTop,
  onAudioDeviceSelect,
  onRefreshAudioDevices,
  onOpacityChange,
  onToggleAlwaysOnTop,
  isCollapsed: controlledCollapsed,
  onCollapsedChange,
  audioDeviceSelectOpen,
  audioDeviceSelectionDisabled,
  sourcePermission,
  onRequestSourcePermission,
}: QuickControlsProps) {
  const { isCollapsed, toggleCollapsed } = useQuickControlActions({
    isCollapsed: controlledCollapsed,
    onCollapsedChange,
  });
  const toggleLabel = resolveToggleLabel(isCollapsed);
  const pinLabel = resolvePinLabel(isAlwaysOnTop);
  const activeDeviceId = resolveActiveDeviceId(audioDevices);

  return (
    <QuickControlsView
      hideAudioSource={hideAudioSource}
      trailingControl={trailingControl}
      collapsedAttentionLabel={collapsedAttentionLabel}
      audioDevices={audioDevices}
      opacityPercent={opacityPercent}
      isAlwaysOnTop={isAlwaysOnTop}
      toggleLabel={toggleLabel}
      pinLabel={pinLabel}
      activeDeviceId={activeDeviceId}
      isCollapsed={isCollapsed}
      audioDeviceSelectOpen={audioDeviceSelectOpen}
      audioDeviceSelectionDisabled={audioDeviceSelectionDisabled}
      onAudioDeviceSelect={onAudioDeviceSelect}
      onRefreshAudioDevices={onRefreshAudioDevices}
      onOpacityChange={onOpacityChange}
      onToggleAlwaysOnTop={onToggleAlwaysOnTop}
      onToggleCollapsed={toggleCollapsed}
      sourcePermission={sourcePermission}
      onRequestSourcePermission={onRequestSourcePermission}
    />
  );
}
