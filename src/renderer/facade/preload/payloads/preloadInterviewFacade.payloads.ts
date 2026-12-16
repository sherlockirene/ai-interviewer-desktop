// Payload builders for preload interview facade calls.

import type { SttListenConfig } from 'shared/stt/types';
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';

export const buildPreloadSttListenConfig = (input: {
  /** 中文：业务传入的 STT 调优配置；不包含 Provider 选择语义。 */
  baseConfig?: SttListenConfig;
  /** 中文：设置页当前选择的音频设备；system 表示应用内系统音频来源。 */
  selectedDeviceId: string | null;
  /** 中文：设置边界已经冻结的中性音频来源，执行层不得重新推导。 */
  routeAudioSource: SttCapabilityRoute['audioSource'];
}) => {
  const audioSource = input.routeAudioSource;
  const mergedConfig: SttListenConfig = {
    ...(input.baseConfig ?? {}),
    /** 中文：在进入 Preload 前冻结中性来源，避免执行层按 Provider 猜测。 */
    audioSource,
  };
  if (
    input.selectedDeviceId &&
    input.selectedDeviceId !== 'system' &&
    (audioSource === 'microphone' || audioSource === 'audio_device')
  ) {
    mergedConfig.deviceId = input.selectedDeviceId;
  }
  return {
    mergedConfig,
    shouldSendConfig: Object.keys(mergedConfig).length > 0,
  };
};
