import {
  type AiCapabilityRouteResolution,
  createAiCapabilityRouteResolution,
  freezeAiCapabilityRoute,
} from 'shared/ai/capabilityRoute';
import type { AppError } from 'shared/appError';
import {
  type CapabilityBinding,
  type CapabilitySelection,
  isCapabilityBindingUsable,
  isCapabilitySelectionUsable,
} from 'shared/capabilities/capabilitySelection';
import {
  type EmbeddingCapabilityRoute,
  createEmbeddingCapabilitySelectionKey,
} from 'shared/embedding/capabilityRoute';

/** 中文：Embedding 路由不可用时供运行时和调用方复用的稳定配置错误。 */
export const EMBEDDING_PROVIDER_NOT_CONFIGURED: AppError = {
  code: 'provider_not_configured',
};

/** 中文：纯路由解析所需的显式设置快照，不读取 Store、window 或登录状态。 */
export type EmbeddingSettingsSnapshot = {
  /** 中文：设置页当前选择的完整 Embedding 能力。 */
  capabilitySelection: CapabilitySelection | null;
  /** 中文：完整选择引用的已验证 Embedding Binding。 */
  capabilityBinding: CapabilityBinding | null;
  /** 中文：Preload Registry 真实注册的 Provider 集合快照；缺失即不可执行。 */
  runtimeAvailableProviders: readonly string[];
  /** 中文：当前 Provider 配置的请求地址，用于发现地址变更并重建路由。 */
  providerBaseUrl: string;
  /** 中文：Server Ollama 控制面绑定地址，用于发现 Server 路由变更。 */
  ollamaServerBaseUrl: string;
  /** 中文：设置页声明可用的 Server Provider 集合，用于校验计费路由。 */
  serverManagedProviders: string;
  /** 中文：当前 Binding 的来源专属模型目录；undefined 表示该来源目录尚未发现。 */
  availableModels: readonly string[] | undefined;
};

/** 中文：设置解析完成后交给 Embedding 执行对象的完整冻结路由。 */
export type EmbeddingExecutionRoute = EmbeddingCapabilityRoute;

/** 中文：纯设置解析得到的 Embedding 路由结果，不创建 Provider 或运行时对象。 */
export type EmbeddingExecutionRouteResolution = AiCapabilityRouteResolution<
  EmbeddingExecutionRoute,
  AppError
>;

const isEmbeddingProviderSource = (
  /** 中文：设置 Binding 中当前 Provider 声明的资源来源。 */
  value: unknown
): value is EmbeddingExecutionRoute['source'] =>
  value === 'byok' || value === 'server';

/**
 * 从显式设置快照解析 Embedding 执行路由。
 * 该纯函数只验证并冻结用户选择，不读取 Store、window 或创建 Provider。
 */
export const resolveEmbeddingExecutionRoute = (
  /** 中文：由设置边界捕获的最小 Embedding 配置快照。 */
  settings: EmbeddingSettingsSnapshot
): EmbeddingExecutionRouteResolution => {
  const selection = settings.capabilitySelection;
  const binding = settings.capabilityBinding;
  if (
    !selection ||
    !binding ||
    selection.domain !== 'embedding' ||
    binding.domain !== 'embedding' ||
    binding.bindingId !== selection.bindingId ||
    !isCapabilityBindingUsable(binding) ||
    !isCapabilitySelectionUsable(selection, [binding])
  ) {
    return createAiCapabilityRouteResolution(
      null,
      EMBEDDING_PROVIDER_NOT_CONFIGURED
    );
  }

  const providerId = binding.providerId;
  const providerSource = binding.source;
  const selectedModel = (selection.modelId ?? binding.modelId ?? '').trim();
  if (!selectedModel || !isEmbeddingProviderSource(providerSource)) {
    return createAiCapabilityRouteResolution(
      null,
      EMBEDDING_PROVIDER_NOT_CONFIGURED
    );
  }
  if (
    settings.availableModels !== undefined &&
    !settings.availableModels.includes(selectedModel)
  ) {
    return createAiCapabilityRouteResolution(
      null,
      EMBEDDING_PROVIDER_NOT_CONFIGURED
    );
  }
  if (
    providerSource === 'byok' &&
    (!binding.secretsProfileId?.trim() || !binding.credentialId?.trim())
  ) {
    return createAiCapabilityRouteResolution(
      null,
      EMBEDDING_PROVIDER_NOT_CONFIGURED
    );
  }

  if (
    providerSource === 'server' &&
    !settings.serverManagedProviders.split(',').includes(providerId)
  ) {
    return createAiCapabilityRouteResolution(
      null,
      EMBEDDING_PROVIDER_NOT_CONFIGURED
    );
  }

  const baseUrl = (
    providerSource === 'server' && providerId === 'ollama'
      ? settings.ollamaServerBaseUrl
      : settings.providerBaseUrl
  ).trim();
  if (!baseUrl) {
    return createAiCapabilityRouteResolution(
      null,
      EMBEDDING_PROVIDER_NOT_CONFIGURED
    );
  }
  if (
    !Array.isArray(settings.runtimeAvailableProviders) ||
    !settings.runtimeAvailableProviders.includes(providerId)
  ) {
    return createAiCapabilityRouteResolution(
      null,
      EMBEDDING_PROVIDER_NOT_CONFIGURED
    );
  }

  const route: EmbeddingExecutionRoute = freezeAiCapabilityRoute({
    domain: 'embedding',
    providerId,
    source: providerSource,
    model: selectedModel,
    baseUrl,
    selectionKey: createEmbeddingCapabilitySelectionKey(
      providerId,
      providerSource,
      selectedModel
    ),
    fallbackReason: null,
    ...(providerSource === 'byok'
      ? {
          secretsProfileId: binding.secretsProfileId,
          credentialId: binding.credentialId,
        }
      : {}),
  });

  return createAiCapabilityRouteResolution(
    route,
    EMBEDDING_PROVIDER_NOT_CONFIGURED
  );
};
