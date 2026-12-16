// Preload runtime assembly for the STT Provider Registry.

import { createBuiltinSttProviderDefinitions } from 'preload/ai/request/stt/sttBuiltinProviderDefinitions';
import {
  type SttProviderRegistry,
  type SttProviderRuntimeRegistration,
  createSttProviderRegistry,
} from 'preload/ai/request/stt/sttProviderRegistry';

/** 中文：preload 根可追加的 STT Provider/Service 运行时注册描述。 */
export type CreateSttRuntimeProviderRegistryOptions = {
  /** 中文：由唯一 ProviderPackage 装配根投影出的完整注册描述。 */
  providerRegistrations?: readonly SttProviderRuntimeRegistration[];
};

/**
 * 中文：创建本次 preload 实例唯一使用的 STT Provider Registry。
 *
 * STT API、批处理控制器与流式运行时只接收结果；Provider/Service 绑定
 * 已由唯一 ProviderPackage 装配根传入。
 */
export const createSttRuntimeProviderRegistry = (
  /** 中文：本次 preload 实例完整的 STT Provider/Service 注册项。 */
  options: CreateSttRuntimeProviderRegistryOptions = {}
): SttProviderRegistry => {
  return createSttProviderRegistry(
    createBuiltinSttProviderDefinitions({
      /** 中文：所有生产和开发 Service 绑定由统一 package 根一次性注入。 */
      runtimeRegistrations: options.providerRegistrations ?? [],
    })
  );
};
