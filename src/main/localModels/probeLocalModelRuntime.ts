/** 中文：组合根统一探测资源声明要求的运行库，不按能力名称分支。 */
import type { LocalModelDescriptor } from 'shared/localModels/types';
import { isApplicationRuntimeReady } from './applicationRuntime';
import { verifyLocalModelRuntimeResources } from './verifyRuntimeResources';
/** 中文：只检查随包只读运行库，不下载模型或创建推理实例。 */
export const probeLocalModelRuntime = (
  /** 中文：受信模型声明。 */ model: LocalModelDescriptor,
  /** 中文：签名应用和运行库位置。 */ location: {
    appRoot: string;
    runtimeBase: string;
    target: string;
    /** 中文：开发环境允许资源目录留有旧模型。 */
    isDevelopment?: boolean;
  }
): boolean => {
  if (model.runtime.packages)
    return isApplicationRuntimeReady(
      model.runtime,
      location.appRoot,
      location.target
    );
  try {
    verifyLocalModelRuntimeResources(
      location.runtimeBase,
      location.target,
      [model],
      { allowDevelopmentModels: location.isDevelopment === true }
    );
    return true;
  } catch {
    return false;
  }
};
