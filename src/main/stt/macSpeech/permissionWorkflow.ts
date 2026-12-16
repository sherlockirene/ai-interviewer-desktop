import type { MacosSttAuthorizationStatus } from 'shared/stt/types';
import type { MacSpeechNativeBinding } from './nativeTypes';

/** 中文：Main 侧原生权限桥接输入，不包含产品层系统设置策略。 */
export interface NativeAuthorizationInput {
  /** 中文：当前平台原生 Speech 权限查询与授权绑定。 */
  binding: MacSpeechNativeBinding;
}

/** 中文：只调用原生授权绑定；系统设置由 AuthorizationCenter 统一负责。 */
export const requestNativeAuthorization = async (
  /** 中文：本次原生授权动作的绑定依赖。 */
  input: NativeAuthorizationInput
): Promise<MacosSttAuthorizationStatus> => {
  return input.binding.requestAuthorization();
};
