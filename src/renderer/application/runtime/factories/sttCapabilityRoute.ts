// Renderer 设置边界生成 STT 路由；执行 Facade 不再读取设置 Store。
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { freezeAiCapabilityRoute } from 'shared/ai/capabilityRoute';
import {
  type AiCapabilityRouteResolution,
  createAiCapabilityRouteResolution,
} from 'shared/ai/capabilityRoute';
import type { AppError } from 'shared/appError';
import {
  type CapabilityBinding,
  type CapabilitySelection,
  isCapabilitySelectionUsable,
} from 'shared/capabilities/capabilitySelection';
import {
  type SttCapabilityRequirement,
  type SttCapabilityRoute,
  createSttCapabilitySelectionKey,
} from 'shared/stt/capabilityRoute';
import {
  SttServiceCapabilityResolutionError,
  getSttServiceCapability,
  getSttServiceRuntimeBindingKey,
} from 'shared/stt/providerCapabilities';
import type { SttAudioSourceKind, SttProviderId } from 'shared/stt/types';
import {
  createSttCredentialRuntimeKey,
  getSttCredentialRuntimeConfigsByCredential,
} from '../bootstrap/sttCredentialRuntime';
import { getRuntimeCapabilityAvailabilitySnapshot } from './capabilityAvailability';
import {
  type SttProviderRuntimeConfigByProvider,
  buildSttProviderRuntimeConfigByProvider,
} from './sttProviderRuntimeConfig';

export type { SttCapabilityRequirement } from 'shared/stt/capabilityRoute';

const STT_ROUTE_NOT_CONFIGURED: AppError = {
  /** 中文：设置边界无法形成可执行 STT 路由时的稳定错误码。 */
  code: 'provider_not_configured',
};

/** 中文：解析 STT 路由所需的最小设置快照。 */
export type SttCapabilitySettingsSnapshot = {
  /** 中文：设置页最终选择的完整 Provider/Service/来源绑定。 */
  capabilitySelection: CapabilitySelection | null;
  /** 中文：设置页保存的能力绑定索引；Route 不再读取旧平行字段。 */
  capabilityBindingsById: Readonly<Record<string, CapabilityBinding>>;
  /** 中文：各 Provider 的凭据或协议参数快照；只在 BYOK route 中透传。 */
  providerConfigByProvider?: SttProviderRuntimeConfigByProvider;
  /** 中文：按冻结安全档案与具体凭据隔离的运行配置；优先于 Provider 级配置。 */
  providerConfigByCredential?: Readonly<
    Record<string, Readonly<Record<string, unknown>>>
  >;
  /** 中文：Preload Registry 真实注册的 Provider + Service 复合键；缺失即不可执行。 */
  runtimeAvailableServiceKeys: readonly string[];
};

/**
 * 中文：从显式设置快照生成 STT 能力路由。
 *
 * 此函数不读取 Store、不访问 window、不发起 IO；它只负责设置选择结果。
 */
export const resolveSttCapabilityRoute = (
  /** 中文：设置层捕获的最小 STT 选择快照。 */
  settings: SttCapabilitySettingsSnapshot,
  /** 中文：业务提出的 Service 能力要求；不包含 Provider 选择。 */
  requirement: SttCapabilityRequirement = {}
): AiCapabilityRouteResolution<SttCapabilityRoute, AppError> => {
  const selection = settings.capabilitySelection;
  const binding = selection
    ? settings.capabilityBindingsById[selection.bindingId]
    : undefined;
  if (
    !selection ||
    !binding ||
    !isCapabilitySelectionUsable(selection, [binding])
  ) {
    return createAiCapabilityRouteResolution(null, STT_ROUTE_NOT_CONFIGURED);
  }

  /** 中文：Binding 的 Provider 在 STT 能力注册表边界收窄为内置 STT 标识。 */
  const providerId = binding.providerId as SttProviderId;
  const source = binding.source;

  let service: ReturnType<typeof getSttServiceCapability>;
  try {
    // 中文：Binding 已冻结 Service；业务意图只能校验兼容性，不能改写用户选择。
    service = getSttServiceCapability(providerId, binding.serviceId);
    const executionKindAllowed =
      (!requirement.executionKind ||
        service.executionKind === requirement.executionKind) &&
      (!requirement.executionKinds?.length ||
        requirement.executionKinds.includes(service.executionKind));
    const modeAllowed =
      !requirement.mode || service.supportedModes.includes(requirement.mode);
    const sourceAllowed = service.supportedSources.includes(source);
    if (!executionKindAllowed || !modeAllowed || !sourceAllowed) {
      return createAiCapabilityRouteResolution(null, STT_ROUTE_NOT_CONFIGURED);
    }
  } catch (error) {
    if (
      error instanceof SttServiceCapabilityResolutionError &&
      error.code === 'unsupported_service'
    ) {
      return createAiCapabilityRouteResolution(null, STT_ROUTE_NOT_CONFIGURED);
    }
    // 中文：配置歧义或未知解析异常必须交给上层错误边界，禁止静默降级。
    throw error;
  }
  if (
    !Array.isArray(settings.runtimeAvailableServiceKeys) ||
    !settings.runtimeAvailableServiceKeys.includes(
      getSttServiceRuntimeBindingKey(providerId, service)
    )
  ) {
    return createAiCapabilityRouteResolution(null, STT_ROUTE_NOT_CONFIGURED);
  }
  const mode = requirement.mode ?? service.supportedModes[0];
  if (!mode) {
    return createAiCapabilityRouteResolution(null, STT_ROUTE_NOT_CONFIGURED);
  }
  const audioSource: SttAudioSourceKind =
    requirement.audioSource ?? 'system_audio';
  const model = selection.modelId?.trim() || binding.modelId?.trim() || null;
  const credentialConfigKey =
    source === 'byok' && binding.secretsProfileId && binding.credentialId
      ? createSttCredentialRuntimeKey({
          providerId,
          secretsProfileId: binding.secretsProfileId,
          credentialId: binding.credentialId,
        })
      : undefined;
  const credentialConfig = credentialConfigKey
    ? settings.providerConfigByCredential?.[credentialConfigKey]
    : undefined;
  if (
    source === 'byok' &&
    service.credentialStorage === 'secure' &&
    (!binding.secretsProfileId || !binding.credentialId || !credentialConfig)
  ) {
    // 中文：安全凭据必须按 Binding 的精确档案恢复；禁止借用同 Provider 的旧配置。
    return createAiCapabilityRouteResolution(null, STT_ROUTE_NOT_CONFIGURED);
  }
  const providerConfig =
    source === 'byok'
      ? service.credentialStorage === 'secure'
        ? credentialConfig
        : (credentialConfig ?? settings.providerConfigByProvider?.[providerId])
      : undefined;
  const route = freezeAiCapabilityRoute({
    domain: 'stt' as const,
    providerId,
    /** 中文：选择层冻结 Provider 下的具体 STT Service。 */
    serviceId: service.serviceId,
    /** 中文：选择层冻结本次 Service 的底层执行形态。 */
    executionKind: service.executionKind,
    /** 中文：选择层冻结本次 Service 的音频调度模式。 */
    mode,
    /** 中文：选择层冻结业务要求的中性音频来源。 */
    audioSource,
    ...(service.requiredPermissions
      ? {
          /** 中文：选择层冻结 Service 的系统权限声明。 */
          requiredPermissions: [...service.requiredPermissions],
        }
      : {}),
    ...(service.capturePermissionPolicy
      ? {
          /** 中文：选择层冻结 Service 的采集权限组合策略。 */
          capturePermissionPolicy: service.capturePermissionPolicy,
        }
      : {}),
    source,
    model,
    selectionKey: createSttCapabilitySelectionKey(
      providerId,
      source,
      model,
      service.serviceId,
      audioSource
    ),
    fallbackReason: null,
    ...(providerConfig ? { providerConfig: { ...providerConfig } } : {}),
  });
  return createAiCapabilityRouteResolution(route, STT_ROUTE_NOT_CONFIGURED);
};

/** 中文：捕获当前设置并生成下一次 STT 请求使用的路由快照。 */
export const getSelectedSttCapabilityRoute = (
  /** 中文：可选的 STT Service 能力要求；默认使用 Provider 的默认 Service。 */
  requirement?: SttCapabilityRequirement
): SttCapabilityRoute | null => {
  const settings = useSettingsStore.getState();
  const runtimeSnapshot = getRuntimeCapabilityAvailabilitySnapshot();
  const selectedAudioSource: SttAudioSourceKind =
    settings.selectedAudioDeviceId &&
    settings.selectedAudioDeviceId !== 'system'
      ? 'audio_device'
      : 'system_audio';
  const resolvedRequirement = {
    ...(requirement ?? {}),
    /** 中文：实时来源由同一份设置快照推导，保存音频可显式覆盖。 */
    audioSource: requirement?.audioSource ?? selectedAudioSource,
  } satisfies SttCapabilityRequirement;
  const runtimeCredentialConfigs = getSttCredentialRuntimeConfigsByCredential();
  const providerConfigByCredential = runtimeCredentialConfigs;
  const resolution = resolveSttCapabilityRoute(
    {
      capabilitySelection: settings.capabilitySelectionByDomain?.stt ?? null,
      capabilityBindingsById: settings.capabilityBindingsById ?? {},
      providerConfigByCredential,
      providerConfigByProvider: buildSttProviderRuntimeConfigByProvider({
        providerConfigs: settings.providerConfigs,
      }),
      runtimeAvailableServiceKeys: runtimeSnapshot?.sttServiceKeys ?? [],
    },
    resolvedRequirement
  );
  return resolution.status === 'available' ? resolution.route : null;
};
