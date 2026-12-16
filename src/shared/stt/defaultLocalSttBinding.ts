// 按系统选择首次启动的本地 STT 完整绑定。
import {
  type CapabilityBinding,
  createCapabilityBindingId,
} from '../capabilities/capabilitySelection';

/** Windows 首次使用随包模型；其他平台保持既有 macOS 默认行为。 */
export const createDefaultLocalSttBinding = (
  platform: string
): CapabilityBinding => {
  const providerId = platform === 'win32' ? 'local-sherpa-onnx' : 'macos';
  const serviceId =
    platform === 'win32' ? 'streaming-zipformer-zh-int8' : 'macos-native';
  return {
    bindingId: createCapabilityBindingId({
      domain: 'stt',
      providerId,
      serviceId,
      source: 'local',
    }),
    domain: 'stt',
    providerId,
    serviceId,
    source: 'local',
    validation: 'valid',
  };
};
