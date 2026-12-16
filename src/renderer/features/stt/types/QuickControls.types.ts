import type { ReactNode } from 'react';
/*
 * Types for STT quick controls UI contract.
 */
import type { SttSourcePermissionState } from '../model/sttSourcePermissionModel';

export type QuickControlAudioDevice = {
  id: string;
  label: string;
  isActive: boolean;
};

export interface QuickControlsProps {
  /** 中文：主页面已提供统一音频入口时收起重复的来源控件。 */
  hideAudioSource?: boolean;
  /** 中文：右端常驻通用入口，通知领域不耦合进语音控件。 */
  trailingControl?: ReactNode;
  /** 中文：折叠时显示的轻量状态说明；有值时显示状态点并提供无障碍描述。 */
  collapsedAttentionLabel?: string;
  audioDevices: QuickControlAudioDevice[];
  opacityPercent: number;
  isAlwaysOnTop: boolean;
  onAudioDeviceSelect: (id: string) => void;
  onRefreshAudioDevices: () => void;
  onOpacityChange: (value: number) => void;
  onToggleAlwaysOnTop: () => void;
  isCollapsed?: boolean;
  onCollapsedChange?: (value: boolean) => void;
  /** 受控展开设备下拉；未提供时下拉自行管理开合（宣传片帧驱动用）。 */
  audioDeviceSelectOpen?: boolean;
  audioDeviceSelectionDisabled?: boolean;
  /** 中文：Quick Control 当前对方来源的权限和实际能力状态。 */
  sourcePermission?: SttSourcePermissionState;
  /** 中文：请求对方来源权限；完成后由容器重新检测真实状态。 */
  onRequestSourcePermission?: () => void | Promise<void>;
}
