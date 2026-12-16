// AI capability selection lifecycle for the settings core.
import { useCallback } from 'react';
import {
  createValidProviderHealth,
  resolveSelectionFailureHealth,
} from 'renderer/application/domain/providers/providerHealthState';
import { reportCapabilitySelectionFailure } from 'renderer/application/runtime/bootstrap/notificationRuntime';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import type { AiProviderId } from 'shared/ai/types';
import type { AppErrorCode } from 'shared/appError';
import type { CapabilitySource } from 'shared/capabilities/capabilitySelection';
import { getCapabilityModelCatalog } from 'shared/capabilities/modelCatalog';
import {
  type AiCapabilityRouteDecision,
  resolveAiCapabilityRouteDecision,
} from './settingsCore.capabilityRouteSelection';

/** 中文：新建 BYOK 凭据验证成功后，复用正式 AI Provider 选择入口所需的上下文。 */
export type AiProviderSelectionOptions = {
  /** 中文：允许刚验证成功但目录异步同步尚未完成的 BYOK 模型参与选择。 */
  allowNewlyValidatedByok?: boolean;
  /** 中文：本次刚验证凭据的连接配置，仅用于所选 Provider 的单模型探测。 */
  modelValidationConfigOverride?: {
    /** 中文：本次刚验证的密钥，仅用于模型探测，不持久化到路由。 */
    apiKey: string;
    /** 中文：本次刚验证的服务地址，仅用于模型探测。 */
    baseUrl: string;
  };
  /** 中文：本次设置选择明确绑定的 BYOK 凭据 ID；Server 不传。 */
  credentialId?: string;
  /** 中文：本次设置选择冻结的安全凭据档案 ID。 */
  secretsProfileId?: string;
};

/** 中文：声明某个 Provider 的单模型探测方式及其 UI 错误状态写入口。 */
export type AiProviderModelValidator = {
  /** 中文：使用已冻结模型执行 Provider 适配器声明的单模型能力探测。 */
  validate: (
    model: string,
    options?: { configOverride?: { apiKey: string; baseUrl: string } }
  ) => Promise<{ ok: boolean; errorCode?: AppErrorCode }>;
  /** 中文：把探测终态写入该 Provider 对应的设置页错误状态。 */
  setErrorCode: (value: AppErrorCode | null) => void;
};

/** 中文：AI Provider 卡片选择及 BYOK 首次选择需要的状态与副作用端口。 */
type UseSettingsCoreAiSelectionInput = {
  /** 中文：当前正式 AI Binding 对应的 Provider。 */
  activeAiProvider: AiProviderId | null;
  /** 中文：当前正式 AI Binding 冻结的来源。 */
  activeAiSource: CapabilitySource | null;
  /** 中文：原子写入正式 Provider、Service、来源、凭据和模型 Binding。 */
  setCapabilityRoute: ReturnType<
    typeof useSettingsStore.getState
  >['setCapabilityRoute'];
  /** 中文：同步 Store 中由旧配置读取的运行时模型字段。 */
  setProviderRuntimeConfigField: ReturnType<
    typeof useSettingsStore.getState
  >['setProviderRuntimeConfigField'];
  /** 中文：清除选中 Provider 既有的运行健康状态。 */
  setDomainProviderHealth: ReturnType<
    typeof useSettingsStore.getState
  >['setDomainProviderHealth'];
  /** 中文：将用户当前选择记忆到登录账户。 */
  persistAiSelection: (providerId: AiProviderId) => Promise<void>;
  /** 中文：按 Provider 注册额外的单模型探测及对应错误状态写入口。 */
  modelValidationByProvider?: Partial<
    Record<AiProviderId, AiProviderModelValidator>
  >;
};

/**
 * 中文：拥有 AI Provider 选择的同步路由提交及其后续异步验证生命周期。
 * 卡片点击与刚保存凭据后的默认选择共用同一正式 Binding 写入口。
 */
export const useSettingsCoreAiSelection = (
  input: UseSettingsCoreAiSelectionInput
) => {
  const commitAiCapabilitySelection = useCallback(
    (
      /** 中文：用户在设置页点击选择的 AI Provider。 */
      providerId: AiProviderId,
      /** 中文：设置页当前选中的 BYOK 凭据 ID；Server 不传。 */
      credentialId?: string,
      /** 中文：新增成功时使用提交阶段冻结的安全凭据档案；普通点击不传。 */
      secretsProfileId?: string
    ): AiCapabilityRouteDecision => {
      const settings = useSettingsStore.getState();
      const decision = resolveAiCapabilityRouteDecision({
        /** 中文：策略读取点击前的权威设置快照。 */
        settings,
        /** 中文：路由 Provider 来自用户刚点击的卡片。 */
        providerId,
        /** 中文：活动 Provider/source 只用于保持当前已冻结路由语义。 */
        activeProvider: input.activeAiProvider,
        activeSource: input.activeAiSource,
        /** 中文：BYOK 路由使用设置页当前选择的精确凭据 ID。 */
        credentialId,
        /** 中文：新增凭据自动选择时沿用提交阶段冻结的档案 ID。 */
        secretsProfileId,
      });
      if (decision.kind === 'unavailable') {
        return decision;
      }
      const aiBinding = decision.binding;

      if (settings.providerConfigs[providerId]?.model !== aiBinding.modelId) {
        input.setProviderRuntimeConfigField(
          providerId,
          'model',
          aiBinding.modelId ?? ''
        );
      }
      // 中文：正式选择和设置页选中状态由同一个 Store 动作原子更新。
      input.setCapabilityRoute(aiBinding, 'user');
      return decision;
    },
    [
      input.activeAiProvider,
      input.activeAiSource,
      input.setCapabilityRoute,
      input.setProviderRuntimeConfigField,
    ]
  );

  const handleAiProviderChange = useCallback(
    async (
      /** 中文：本次需要正式选择的 AI Provider。 */
      providerId: AiProviderId,
      /** 中文：凭据刚验证保存时传入的精确上下文；普通卡片点击为空。 */
      options: AiProviderSelectionOptions = {}
    ): Promise<void> => {
      const settings = useSettingsStore.getState();
      const hasAvailableProvider =
        settings.availableProvidersByDomain.ai.includes(providerId);
      const selectedCredentialId = options.credentialId?.trim() ?? '';
      const selectedSecretsProfileId = options.secretsProfileId?.trim() ?? '';
      const hasNewlyValidatedByokModels =
        options.allowNewlyValidatedByok === true &&
        settings.providerSourceByDomain.ai?.[providerId] === 'byok' &&
        (selectedCredentialId.length > 0 && selectedSecretsProfileId.length > 0
          ? (getCapabilityModelCatalog({
              catalogs: settings.capabilityModelCatalogs,
              domain: 'ai',
              providerId,
              source: 'byok',
              credential: {
                secretsProfileId: selectedSecretsProfileId,
                credentialId: selectedCredentialId,
              },
            })?.length ?? 0)
          : 0) > 0;
      const secretsProfileId =
        options.secretsProfileId?.trim() ||
        settings.byokActiveProfileId.trim() ||
        'default';
      let credentialId = options.credentialId?.trim();
      if (settings.providerSourceByDomain.ai[providerId] === 'byok') {
        const currentSelection = settings.capabilitySelectionByDomain.ai;
        const currentBinding = currentSelection
          ? settings.capabilityBindingsById[currentSelection.bindingId]
          : undefined;
        if (
          !credentialId &&
          currentBinding?.providerId === providerId &&
          currentBinding.source === 'byok' &&
          currentBinding.secretsProfileId === secretsProfileId
        ) {
          credentialId = currentBinding.credentialId;
        }
        if (!credentialId) {
          credentialId =
            (await window.App?.byokSecrets?.getLastUsedCredentialId(
              providerId,
              secretsProfileId
            )) ?? undefined;
        }
      }
      const decision: AiCapabilityRouteDecision =
        hasAvailableProvider || hasNewlyValidatedByokModels
          ? commitAiCapabilitySelection(
              providerId,
              credentialId,
              settings.providerSourceByDomain.ai[providerId] === 'byok'
                ? secretsProfileId
                : undefined
            )
          : { kind: 'unavailable', reason: 'validation_required' };
      const committedSelection = decision.kind !== 'unavailable';

      if (options.allowNewlyValidatedByok && !committedSelection) {
        // 中文：BYOK 没有可冻结的 LLM 模型时，保持当前路由和任务模型覆盖不变。
        return;
      }
      if (!committedSelection) {
        const health = resolveSelectionFailureHealth(
          decision.kind === 'unavailable'
            ? decision.reason
            : 'validation_required',
          settings.providerSourceByDomain.ai[providerId] ?? null
        );
        input.setDomainProviderHealth('ai', providerId, health);
        reportCapabilitySelectionFailure({
          domain: 'ai',
          providerId,
          reason: health.code ?? undefined,
        });
        return;
      }
      if (committedSelection) {
        const binding = decision.binding;
        const health =
          binding?.validation !== 'valid'
            ? resolveSelectionFailureHealth(
                binding.validationReason ?? 'validation_required',
                binding.source === 'server' ? 'server' : 'byok'
              )
            : createValidProviderHealth(
                binding?.source === 'server' ? 'server' : 'byok'
              );
        input.setDomainProviderHealth('ai', providerId, health);
        if (health.status === 'invalid')
          reportCapabilitySelectionFailure({
            domain: 'ai',
            providerId,
            serviceId: binding?.serviceId,
            source: health.source === 'server' ? 'server' : 'byok',
            reason: health.code ?? undefined,
          });
        void input.persistAiSelection(providerId);
      }

      const modelValidator = input.modelValidationByProvider?.[providerId];
      if (
        committedSelection &&
        options.allowNewlyValidatedByok &&
        modelValidator
      ) {
        const selectedState = useSettingsStore.getState();
        const selection = selectedState.capabilitySelectionByDomain.ai;
        const binding = selection
          ? selectedState.capabilityBindingsById[selection.bindingId]
          : undefined;
        if (
          selection &&
          binding?.providerId === providerId &&
          binding.source === 'byok' &&
          binding.serviceId === 'llm' &&
          typeof binding.modelId === 'string' &&
          binding.modelId.length > 0
        ) {
          const modelValidation = await modelValidator.validate(
            binding.modelId,
            {
              configOverride: options.modelValidationConfigOverride,
            }
          );
          const currentSelection =
            useSettingsStore.getState().capabilitySelectionByDomain.ai;
          if (currentSelection?.bindingId === selection.bindingId) {
            modelValidator.setErrorCode(
              modelValidation.ok
                ? null
                : (modelValidation.errorCode ?? 'provider_not_configured')
            );
          }
        }
      }
    },
    [
      commitAiCapabilitySelection,
      input.persistAiSelection,
      input.setDomainProviderHealth,
      input.modelValidationByProvider,
    ]
  );

  return {
    handleAiProviderChange,
  };
};
