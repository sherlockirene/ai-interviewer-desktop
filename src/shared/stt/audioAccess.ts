// Shared STT audio permission policy; it does not know the selected Provider.
import type { PermissionId } from 'shared/permissions/types';
import type { SttCapturePermissionPolicy } from './providerCapabilities';

/** 中文：STT 启动阶段实际可检查的系统权限。 */
export type SttAudioAccessPermission = Extract<
  PermissionId,
  'microphone' | 'screen' | 'speech'
>;

/** 中文：从 Service 和 Source 声明计算本次采集需要的权限。 */
export type SttAudioAccessRequirement = Readonly<{
  /** 中文：Service 显式声明的系统权限；不通过 Provider ID 推断。 */
  declaredPermissions?: readonly PermissionId[];
  /** 中文：Source Adapter 显式声明的系统权限；不在公共层按来源类型猜测。 */
  sourcePermissions?: readonly PermissionId[];
  /** 中文：是否根据 system/设备输入方式补充采集权限。 */
  capturePermissionPolicy?: SttCapturePermissionPolicy;
}>;

/**
 * 中文：计算 STT 音频采集所需的权限集合。
 *
 * 这是纯函数，设置选择层负责提供 Service 声明，执行层只消费结果。
 * 返回顺序稳定且自动去重，便于权限检查和测试保持确定性。
 */
export const resolveSttAudioAccessPermissions = (
  /** 中文：本次 STT Service 与 Source 的权限声明。 */
  input: SttAudioAccessRequirement
): SttAudioAccessPermission[] => {
  const permissions = new Set<SttAudioAccessPermission>();

  for (const permission of input.declaredPermissions ?? []) {
    if (
      permission === 'microphone' ||
      permission === 'screen' ||
      permission === 'speech'
    ) {
      permissions.add(permission);
    }
  }

  const policy = input.capturePermissionPolicy ?? 'declared_plus_input';
  if (policy === 'declared_plus_input') {
    for (const permission of input.sourcePermissions ?? []) {
      if (
        permission === 'microphone' ||
        permission === 'screen' ||
        permission === 'speech'
      ) {
        permissions.add(permission);
      }
    }
  }

  // 中文：来源缺失或策略仅声明能力时，只返回 Service 声明的权限。
  return [...permissions];
};
