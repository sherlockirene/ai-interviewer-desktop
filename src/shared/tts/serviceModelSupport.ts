/** 中文：目录与执行共用的纯模型规则校验，不依赖运行时 Provider 注册表。 */
import type { ProviderTtsServiceManifest } from 'shared/providers/types';

/** 中文：模型规则由服务声明提供，无效规则在 Manifest 装配时拒绝。 */
export const supportsTtsModel = (
  /** 中文：待校验服务的可序列化模型边界。 */
  service: Pick<ProviderTtsServiceManifest, 'modelIdPattern'>,
  /** 中文：目录发现或路由冻结的模型 ID。 */
  model: string
): boolean => new RegExp(service.modelIdPattern).test(model);

/** 中文：按已选型号投影音色目录，不让旧快照使用新型号专属音色。 */
export const getTtsVoicesForModel = (
  /** 中文：Provider 声明的服务音色。 */
  service: Pick<ProviderTtsServiceManifest, 'voices'>,
  /** 中文：设置或请求已冻结的模型 ID。 */
  model: string
): ProviderTtsServiceManifest['voices'] =>
  service.voices.filter(voice => !voice.models || voice.models.includes(model));
