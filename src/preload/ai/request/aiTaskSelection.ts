// aiTaskSelection resolves provider/config selection before execution.
import type { AiRequestSelectionSnapshot, AiTaskType } from 'lib/ai/types';
import { resolveAiTaskExecutionPolicy } from 'lib/ai/policy/aiTaskExecutionPolicyResolver';
import { freezeAiCapabilityRoute } from 'shared/ai/capabilityRoute';
import {
  replaceModelCapabilitiesForSource,
  resolveModelCapabilitiesForSource,
} from 'shared/ai/modelCapabilities';
import { normalizeAiProviderId } from 'shared/ai/providerId';
import type { AiProviderId } from 'shared/ai/types';
import { replaceCapabilityModelCatalog } from 'shared/capabilities/modelCatalog';
import type {
  AiTaskExecutionRoute,
  AiTaskProviderBinding,
} from './aiTaskExecutionRoute';

import { preloadLogger } from '../../logger';
import {
  type AiSettingsSnapshot,
  resolveRuntimeProviderConfig,
} from '../core/aiConfig';
import { createProviderError } from '../core/providerError';
import type {
  AiProviderRegistry,
  RuntimeProviderConfig,
  RuntimeProviderId,
} from '../core/providerRegistry';
import { resolveByokProviderRuntimeCredential } from './aiByokRuntimeCredentials';
import { resolveAiTaskRoute } from './aiTaskModelResolver';

export const logPipelinePhase = (
  phase: string,
  payload: Record<string, unknown>
) => {
  preloadLogger.info('[ai.pipeline.phase]', {
    phase,
    ...payload,
  });
};

export const resolveActiveProviderForRequest = (input: {
  /** 中文：设置边界已经冻结的 Provider 选择。 */
  selectedProvider: unknown;
  /** 中文：设置边界确认仍可使用的 Provider 列表。 */
  availableProviders: AiProviderId[];
}): AiProviderId | null => {
  const selectedProvider = normalizeAiProviderId(input.selectedProvider);
  if (selectedProvider && input.availableProviders.includes(selectedProvider)) {
    return selectedProvider;
  }
  return null;
};

export const hydrateByokRuntimeCredentials = async (input: {
  runtimeProvider: RuntimeProviderId;
  providerSource: 'byok' | 'server';
  /** 中文：本次 Binding 冻结的安全存储档案 ID。 */
  secretsProfileId?: string;
  /** 中文：本次 Binding 冻结的具体安全凭据 ID。 */
  credentialId?: string;
  runtimeConfig: RuntimeProviderConfig;
  /** 中文：本次应用实例注入的 LLM Provider Registry。 */
  providerRegistry: AiProviderRegistry;
}): Promise<RuntimeProviderConfig> => {
  if (input.providerSource !== 'byok') {
    return input.runtimeConfig;
  }
  const secretsProfileId = input.secretsProfileId?.trim();
  const credentialId = input.credentialId?.trim();
  if (!secretsProfileId || !credentialId) {
    throw createProviderError(
      'provider_not_configured',
      'missing_frozen_byok_credential_reference'
    );
  }
  const registryItem = input.providerRegistry.resolve(input.runtimeProvider);
  const applyApiKeyForByok = registryItem.applyApiKeyForByok;
  if (!applyApiKeyForByok) {
    throw createProviderError(
      'provider_not_configured',
      'missing_byok_credential_adapter'
    );
  }
  const byokCredential = await resolveByokProviderRuntimeCredential(
    input.runtimeProvider,
    secretsProfileId,
    credentialId,
    input.runtimeConfig.baseUrl
  );
  if (!byokCredential) {
    throw createProviderError(
      'provider_not_configured',
      'frozen_byok_credential_unavailable'
    );
  }
  const endpointConfig = resolveRuntimeProviderConfig(
    {},
    input.runtimeProvider,
    { baseUrl: byokCredential.baseUrl }
  );
  // 中文：忽略运行配置中可能遗留的其他密钥，始终以冻结引用覆盖。
  return {
    ...applyApiKeyForByok(input.runtimeConfig, byokCredential.apiKey),
    /** 中文：请求地址来自同一份冻结凭据，避免串用 Provider 全局配置。 */
    baseUrl: endpointConfig.baseUrl,
  };
};

const createAiTaskSelectionKey = (input: {
  /** 中文：当前文本任务能力域。 */
  domain: 'ai';
  /** 中文：选择层最终采用的 Provider。 */
  providerId: AiProviderId;
  /** 中文：选择层最终采用的 BYOK 或 Server 来源。 */
  source: 'byok' | 'server';
  /** 中文：选择层最终采用的模型。 */
  model: string;
  /** 中文：区分同 Provider/模型下不同冻结凭据的稳定引用。 */
  credentialReference?: string;
}): string =>
  [
    input.domain,
    input.providerId,
    input.source,
    input.model,
    input.credentialReference ?? '',
  ].join(':');

/** 中文：选择层同时交付纯数据 Route 和仅供 Preload 使用的运行时 Binding。 */
export type AiTaskSelection = Readonly<{
  /** 中文：选择阶段冻结的纯数据执行路由。 */
  route: AiTaskExecutionRoute;
  /** 中文：执行阶段使用的 Provider 运行时绑定，不属于 Route。 */
  binding: AiTaskProviderBinding;
  /** 中文：选择阶段用于诊断当前候选集合的 Provider 列表。 */
  availableProviders: AiProviderId[];
}>;

export type { AiTaskExecutionRoute } from './aiTaskExecutionRoute';

/** 中文：选择边界的最终快照；执行层只消费该对象，不再回读设置。 */
const freezeAiTaskSelection = (selection: AiTaskSelection): AiTaskSelection =>
  Object.freeze({
    /** 中文：在结果交付边界调用公共冻结器，避免同一路由重复深拷贝。 */
    route: freezeAiCapabilityRoute(selection.route),
    /** 中文：只冻结执行能力引用，不冻结 Provider 适配器函数本身。 */
    binding: Object.freeze({ ...selection.binding }),
    /** 中文：候选项是字符串，只需复制并冻结数组，不需要通用递归克隆。 */
    availableProviders: Object.freeze([...selection.availableProviders]),
  }) as AiTaskSelection;

/**
 * 中文注释：统一完成 Provider 选择、配置水合和 Route 冻结。
 */
export const resolveAiTaskSelection = async (
  initialSnapshot: AiSettingsSnapshot,
  options: {
    /** 中文：准备输入前与预算同时冻结的设置选择；只覆盖本次路由，不写设置。 */
    selectionSnapshot?: AiRequestSelectionSnapshot;
    taskType?: AiTaskType;
    /** 中文：本次应用实例注入的 LLM Provider Registry。 */
    providerRegistry: AiProviderRegistry;
  }
): Promise<AiTaskSelection> => {
  let snapshot = initialSnapshot;
  const frozen = options.selectionSnapshot;
  if (frozen) {
    const binding = { ...frozen.binding };
    const providerId = normalizeAiProviderId(binding.providerId);
    if (
      !providerId ||
      binding.domain !== 'ai' ||
      (binding.source !== 'byok' && binding.source !== 'server')
    )
      throw createProviderError(
        'provider_not_configured',
        'invalid_frozen_ai_selection'
      );
    const credential = {
      secretsProfileId: binding.secretsProfileId ?? '',
      credentialId: binding.credentialId ?? '',
    };
    const catalogs =
      frozen.availableModels !== undefined
        ? replaceCapabilityModelCatalog(
            {},
            binding.source === 'server'
              ? {
                  domain: 'ai',
                  providerId,
                  source: 'server',
                  models: [...frozen.availableModels],
                }
              : {
                  domain: 'ai',
                  providerId,
                  source: 'byok',
                  credential,
                  models: [...frozen.availableModels],
                }
          )
        : {};
    snapshot = {
      ...snapshot,
      capabilityBindingsById: { [binding.bindingId]: binding },
      capabilitySelectionByDomain: {
        ai: {
          domain: 'ai',
          bindingId: binding.bindingId,
          modelId: binding.modelId,
        },
      },
      capabilitySelectionByTask: {},
      capabilityModelCatalogs: catalogs,
      aiAvailableProviders: [providerId],
      aiModelCapabilitiesBySource: replaceModelCapabilitiesForSource({
        providerId,
        source: binding.source,
        credential,
        capabilities:
          frozen.modelCapability && binding.modelId
            ? { [binding.modelId]: frozen.modelCapability }
            : {},
      }),
      providerConfigs: {
        ...snapshot.providerConfigs,
        [providerId]: { baseUrl: frozen.baseUrl, model: binding.modelId },
      },
    };
  }
  const providerRegistry = options.providerRegistry;
  const availableProviders = snapshot.aiAvailableProviders ?? [];
  const taskRoute = resolveAiTaskRoute({
    snapshot,
    taskType: options?.taskType,
  });
  const selectedProvider = taskRoute.providerId;
  let providerId = resolveActiveProviderForRequest({
    selectedProvider,
    availableProviders,
  });
  // 中文：任务路由已经在选择边界读取领域来源；这里不再重复读取旧镜像。
  const source = taskRoute.providerSource;
  const serverManagedProviders = new Set<string>([
    ...(snapshot.aiServerManagedProviders ?? []),
    ...(snapshot.serverManagedProvidersByDomain?.ai &&
    Array.isArray(snapshot.serverManagedProvidersByDomain.ai)
      ? snapshot.serverManagedProvidersByDomain.ai
      : []),
  ]);
  const allowServerManagedFallbackSelection =
    !providerId &&
    availableProviders.length === 0 &&
    Boolean(selectedProvider) &&
    source === 'server' &&
    serverManagedProviders.has(selectedProvider as string);
  if (allowServerManagedFallbackSelection && selectedProvider) {
    providerId = selectedProvider;
  }
  if (!providerId) {
    preloadLogger.warn('[ai] provider not configured', {
      selectedProvider: selectedProvider ?? null,
      availableProviders,
      runtimeProvider: null,
      reason:
        availableProviders.length === 0
          ? 'available_providers_empty'
          : 'selected_provider_not_available',
    });
    throw createProviderError(
      'provider_not_configured',
      availableProviders.length === 0
        ? 'available_providers_empty'
        : 'selected_provider_not_available'
    );
  }

  const runtimeProvider = providerRegistry.isRuntimeProvider(providerId)
    ? providerId
    : null;
  if (!runtimeProvider) {
    preloadLogger.warn('[ai] provider not configured', {
      providerId,
      runtimeProvider,
    });
    throw createProviderError('provider_not_configured');
  }
  const providerRegistryItem = providerRegistry.resolve(runtimeProvider);
  // 中文：模型只能来自本任务正式 Binding；不再读取独立字符串覆盖。
  const selectedModel = taskRoute.selectedModel;

  if (!source) {
    preloadLogger.error('[ai] provider source not selected', {
      providerId,
      taskRouteProviderSource: taskRoute.providerSource,
    });
    throw createProviderError('provider_source_not_selected');
  }

  if (!providerRegistryItem.supportsSource(source)) {
    preloadLogger.warn('[ai] selected provider source is unsupported', {
      providerId,
      providerSource: source,
      reason: 'settings_route_requires_resync',
    });
    throw createProviderError('provider_not_configured');
  }
  if (!selectedModel) {
    throw createProviderError(
      'provider_not_configured',
      'selected_model_not_selected'
    );
  }

  logPipelinePhase('provider_resolved', {
    providerId,
    runtimeProvider,
    registryProviderResolved: true,
    selectedModel,
    resolvedModel: null,
    fallbackReason: null,
  });

  let runtimeProviderConfig = resolveRuntimeProviderConfig(
    snapshot,
    runtimeProvider,
    { model: selectedModel }
  );
  // 中文：BYOK 能力快照必须与正式 Binding 冻结的凭据精确匹配。
  const selectedModelCapabilityCredential =
    source === 'byok' &&
    taskRoute.secretsProfileId?.trim() &&
    taskRoute.credentialId?.trim()
      ? {
          secretsProfileId: taskRoute.secretsProfileId,
          credentialId: taskRoute.credentialId,
        }
      : undefined;
  const selectedModelCapabilities = resolveModelCapabilitiesForSource({
    modelCapabilitiesBySource: snapshot.aiModelCapabilitiesBySource,
    providerId,
    source,
    credential: selectedModelCapabilityCredential,
  });
  runtimeProviderConfig = {
    ...runtimeProviderConfig,
    // 中文：缺少精确快照时显式保持未知，禁止沿用未按来源/凭据隔离的旧元数据。
    modelCapabilities: selectedModelCapabilities,
  };

  runtimeProviderConfig = await hydrateByokRuntimeCredentials({
    runtimeProvider,
    providerSource: source,
    secretsProfileId: taskRoute.secretsProfileId,
    credentialId: taskRoute.credentialId,
    runtimeConfig: runtimeProviderConfig,
    providerRegistry,
  });

  const configValidation = providerRegistryItem.validateConfigForSource({
    config: runtimeProviderConfig,
    source,
  });
  if (!configValidation.ok) {
    preloadLogger.warn('[ai] provider missing credentials', {
      providerId,
      runtimeProvider,
      source,
      reason: configValidation.reason,
    });
    throw createProviderError(configValidation.errorCode);
  }

  let { requestUrl, requestModel } = providerRegistryItem.resolveRequestTarget(
    runtimeProviderConfig
  );
  if (
    source === 'server' &&
    providerRegistryItem.supportsServerBindingEndpoint
  ) {
    const preAuthorizeEndpoint =
      providerRegistryItem.resolveServerBindingEndpoint?.({
        ollamaServerBaseUrl: snapshot.ollamaServerBaseUrl,
      }) ?? null;
    if (preAuthorizeEndpoint) {
      runtimeProviderConfig = providerRegistryItem.applyServerBindingEndpoint
        ? providerRegistryItem.applyServerBindingEndpoint(
            runtimeProviderConfig,
            preAuthorizeEndpoint
          )
        : runtimeProviderConfig;
      const nextTarget = providerRegistryItem.resolveRequestTarget(
        runtimeProviderConfig
      );
      requestUrl = nextTarget.requestUrl;
      requestModel = nextTarget.requestModel;
    }
  }

  logPipelinePhase('selection_resolved', {
    providerId,
    runtimeProvider,
    source,
    selectedModel: selectedModel ?? null,
    resolvedModel: requestModel,
    fallbackReason: null,
  });

  const capabilityRoute: AiTaskExecutionRoute = {
    /** 中文：文本任务统一属于 ai 能力域。 */
    domain: 'ai' as const,
    /** 中文：设置边界最终解析出的 Provider。 */
    providerId,
    /** 中文：本次请求最终采用的 BYOK 或 Server 来源。 */
    source,
    /** 中文：本次请求最终采用的模型。 */
    model: requestModel,
    /** 中文：本次请求的稳定选择身份。 */
    selectionKey: createAiTaskSelectionKey({
      domain: 'ai',
      providerId,
      source,
      model: requestModel,
      credentialReference:
        source === 'byok'
          ? `${taskRoute.secretsProfileId ?? ''}/${taskRoute.credentialId ?? ''}`
          : undefined,
    }),
    /** 中文：正式 Binding 的非敏感凭据引用随本次请求一起冻结。 */
    ...(source === 'byok'
      ? {
          secretsProfileId: taskRoute.secretsProfileId,
          credentialId: taskRoute.credentialId,
        }
      : {}),
    /** 中文：设置阶段对来源或模型的修正原因。 */
    fallbackReason: null,
    runtimeProvider,
    runtimeProviderConfig,
    requestUrl,
    requestModel,
    serverDualChannelPricingProviders:
      snapshot.aiServerDualChannelPricingProviders ?? [],
    serverReserveEstimates: snapshot.aiServerReserveEstimates ?? {},
    serverReservePolicies: snapshot.aiServerReservePolicies ?? {},
    reasoningConfig: {
      modelCapabilities: selectedModelCapabilities
        ? { [providerId]: selectedModelCapabilities }
        : {},
      resolved: true,
      reasoning: frozen
        ? frozen.reasoning
        : resolveAiTaskExecutionPolicy({
            taskType: options.taskType ?? 'interview-answer',
            providerId,
            bindingId: taskRoute.bindingId,
            modelId: requestModel,
            modelCapability: selectedModelCapabilities?.[requestModel],
            reasoning: snapshot.aiDefaultReasoning,
            resourceConfig: snapshot.aiTaskParameterConfig,
          }).reasoning,
    },
  };

  return freezeAiTaskSelection({
    availableProviders,
    route: capabilityRoute,
    binding: {
      /** 中文：执行层只接收 Provider 运行所需的最小能力集合。 */
      createRuntimeProvider: providerRegistryItem.createRuntimeProvider,
      /** 中文：流式错误策略属于运行时绑定，不参与任务选择。 */
      streamFallbackPolicy: providerRegistryItem.streamFallbackPolicy,
      /** 中文：Provider 错误映射属于运行时绑定，不进入 Route。 */
      mapProviderError: providerRegistryItem.mapProviderError,
      /** 中文：服务端地址绑定能力属于运行时绑定。 */
      supportsServerBindingEndpoint:
        providerRegistryItem.supportsServerBindingEndpoint,
      /** 中文：服务端地址应用函数只在存在时传入。 */
      ...(providerRegistryItem.applyServerBindingEndpoint
        ? {
            applyServerBindingEndpoint:
              providerRegistryItem.applyServerBindingEndpoint,
          }
        : {}),
      /** 中文：计费授权后重新计算实际请求目标。 */
      resolveRequestTarget: providerRegistryItem.resolveRequestTarget,
    },
  });
};
