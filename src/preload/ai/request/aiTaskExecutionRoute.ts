import type { AiCapabilityRoute } from 'shared/ai/capabilityRoute';
import type { AiRequestReasoning } from 'lib/ai/types';
import type { AiProviderId } from 'shared/ai/types';
import type {
  AuthAiReserveEstimate,
  AuthAiReservePolicy,
  AuthModelCapabilities,
} from 'shared/auth/types';

import type {
  ProviderRegistryItem,
  RuntimeProviderConfig,
  RuntimeProviderId,
} from '../core/providerRegistry';

/** 中文：执行层读取的模型推理设置，已由设置层从原始快照解析完成。 */
export type AiTaskReasoningRouteConfig = {
  /** 中文：各 Provider 的模型能力声明，用于判断模型是否支持 reasoning。 */
  modelCapabilities?: Partial<Record<AiProviderId, AuthModelCapabilities>>;
  /** 中文：思考意图已在选择边界完成解析，包括未指定的情况。 */
  resolved?: boolean;
  /** 中文：与生成预算一起冻结的完整任务思考意图。 */
  reasoning?: AiRequestReasoning;
};

/** 中文：设置层解析后交给统一 LLM 执行链的不可变、纯数据路由。 */
export type AiTaskExecutionRoute = AiCapabilityRoute & {
  /** 中文：文本任务统一使用 ai 能力域，供公共生命周期和 Debug 关联。 */
  domain: 'ai';
  /** 中文：设置 Binding 冻结的唯一请求来源，也是计费路径的唯一判断依据。 */
  source: 'byok' | 'server';
  /** 中文：业务能力选择的稳定 Provider 标识。 */
  providerId: AiProviderId;
  /** 中文：运行时注册表使用的 Provider 标识。 */
  runtimeProvider: RuntimeProviderId;
  /** 中文：已完成来源水合的 Provider 运行配置，执行层不得回读设置。 */
  runtimeProviderConfig: RuntimeProviderConfig;
  /** 中文：已解析的 Provider 请求地址，执行层不得根据设置再次改写。 */
  requestUrl: string;
  /** 中文：已解析的最终请求模型。 */
  requestModel: string;
  /** 中文：Server 双通道计费 Provider 列表，供公共计费描述使用。 */
  serverDualChannelPricingProviders: AiProviderId[];
  /** 中文：Server 预留金额估算，供公共计费描述使用。 */
  serverReserveEstimates: Partial<Record<AiProviderId, AuthAiReserveEstimate>>;
  /** 中文：Server 输出 token 预留策略，供公共 token 估算使用。 */
  serverReservePolicies: Partial<Record<AiProviderId, AuthAiReservePolicy>>;
  /** 中文：已解析的 reasoning 设置，不再携带完整设置快照。 */
  reasoningConfig: AiTaskReasoningRouteConfig;
};

/**
 * 中文：一次执行实际绑定的 Provider 运行时实现。
 *
 * Binding 与 Route 分开，Route 可以安全地作为纯配置快照传递；Provider
 * 适配器、错误映射函数等运行时对象只在 Preload 执行边界内使用。
 */
export type AiTaskProviderBinding = Readonly<{
  /** 中文：创建当前请求实际使用的 Provider transport。 */
  createRuntimeProvider: ProviderRegistryItem['createRuntimeProvider'];
  /** 中文：决定流式传输失败时回退还是终止。 */
  streamFallbackPolicy: ProviderRegistryItem['streamFallbackPolicy'];
  /** 中文：把 Provider transport 错误映射成统一应用错误。 */
  mapProviderError: ProviderRegistryItem['mapProviderError'];
  /** 中文：标识当前 Provider 是否支持服务端下发请求地址。 */
  supportsServerBindingEndpoint: ProviderRegistryItem['supportsServerBindingEndpoint'];
  /** 中文：把服务端下发的地址写入本次运行配置。 */
  applyServerBindingEndpoint?: ProviderRegistryItem['applyServerBindingEndpoint'];
  /** 中文：根据本次运行配置生成请求地址和模型。 */
  resolveRequestTarget: ProviderRegistryItem['resolveRequestTarget'];
}>;
