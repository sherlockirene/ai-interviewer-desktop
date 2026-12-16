/** 中文：同一次输入设备枚举中的身份信息；空分组不提供物理身份依据。 */
export type AudioInputIdentity = { deviceId: string; groupId?: string };

/** 中文：只在身份有明确依据时判定冲突；系统音频是独立的采集来源。 */
export function compareAudioInputDevices(
  /** 中文：对方选中的输入设备或系统音频。 */ remoteId: string | null,
  /** 中文：己方选中的输入设备。 */ localId: string | null,
  /** 中文：最新浏览器输入设备枚举。 */ devices: readonly AudioInputIdentity[]
): 'same' | 'different' | 'unknown' {
  if (!remoteId || !localId) return 'unknown';
  if (remoteId === 'system') return 'different';
  if (remoteId === localId) return 'same';
  if (remoteId !== 'default' && localId !== 'default') return 'different';
  const remote = devices.find(device => device.deviceId === remoteId);
  const local = devices.find(device => device.deviceId === localId);
  if (!remote?.groupId || !local?.groupId) return 'unknown';
  return remote.groupId === local.groupId ? 'same' : 'different';
}
