// STT Provider section for SettingsProviderSection.
import type { ReactNode } from 'react';
import type { ByokCredentialEditTarget } from 'renderer/features/settings/model/settingsProviderUiRegistry';
import type { ProviderHealthState } from 'renderer/store/settings/settingsStoreDefaults';
import type { SttProviderSource } from 'renderer/store/settings/useSettingsStore';
import type {
  CapabilityBinding,
  CapabilitySelection,
} from 'shared/capabilities/capabilitySelection';
import { isCapabilityBindingUsable } from 'shared/capabilities/capabilitySelection';
import type { ByokSecretCredentialSummary } from 'shared/secrets/types';
import { STT_PROVIDER_CAPABILITIES } from 'shared/stt/providerCapabilities';
import type { SttServiceCapability } from 'shared/stt/providerCapabilities';
import type {
  MacosSttAuthorizationStatus,
  SttProviderId,
} from 'shared/stt/types';
import type { AvailableText } from '../../../types/SettingsProviderSection.types';
import { SttProviderCard } from './cards/SttProviderCard';

type CardSurfaceClassNames = {
  availableCardBase: string;
  availableCardSelected: string;
  availableCardError?: string;
};

type SttCapabilityCardModel = {
  /** 中文：卡片所属 Provider。 */
  providerId: SttProviderId;
  /** 中文：卡片所属的具体 STT Service。 */
  service: SttServiceCapability;
  /** 中文：卡片当前展示的来源；来源按钮切换会重新冻结 Binding。 */
  source: SttProviderSource;
  /** 中文：点击卡片时提交的当前完整能力绑定。 */
  bindingId: string;
  /** 中文：同一张卡支持的来源到完整 Binding 的映射。 */
  bindingIdBySource: Partial<Record<SttProviderSource, string>>;
  /** 中文：同一 Provider 多套 BYOK 凭据的可读标识。 */
  credentialLabel: string | null;
  /** 中文：真实用户别名；脱敏摘要不能回填为可编辑名称。 */
  credentialDisplayName: string | null;
  /** 中文：BYOK Binding 冻结的安全存储档案 ID。 */
  secretsProfileId: string | null;
  /** 中文：BYOK Binding 冻结的具体凭据 ID。 */
  credentialId: string | null;
  /** 中文：当前冻结选择是否属于该卡。 */
  isSelected: boolean;
  /** 中文：该卡可切换的来源集合。 */
  sourceCapabilities: {
    local?: boolean;
    byok: boolean;
    server: boolean;
  };
};

/** 中文：卡片展示标签和可编辑别名都从同一份安全存储摘要派生。 */
const resolveCredentialSummaryPresentation = (input: {
  providerId: SttProviderId;
  credentialId?: string | null;
  summaries?: readonly ByokSecretCredentialSummary[];
}): { cardLabel: string | null; editableLabel: string | null } => {
  const summary = input.summaries?.find(
    item => item.credentialId === input.credentialId
  );
  const label = summary?.label?.trim();
  const editableLabel =
    label &&
    label.toLocaleLowerCase() !== input.providerId.toLocaleLowerCase() &&
    label.toLocaleLowerCase() !== `${input.providerId} byok`.toLocaleLowerCase()
      ? label
      : null;
  const cardLabel =
    editableLabel ??
    (!input.credentialId || input.credentialId === 'default'
      ? null
      : (summary?.displayMask ?? input.credentialId));
  return { cardLabel, editableLabel };
};

const resolveSttBindingCardModels = (input: {
  /** 中文：设置页当前可见的 STT Provider 顺序。 */
  providers: readonly SttProviderId[];
  /** 中文：设置单例保存的有效 STT Binding。 */
  bindings: readonly CapabilityBinding[];
  /** 中文：设置单例当前冻结的完整 STT 选择。 */
  selection?: CapabilitySelection | null;
  /** 中文：安全存储按 Provider 返回的非敏感凭据摘要。 */
  byokCredentialSummariesByProvider?: Readonly<
    Partial<Record<string, readonly ByokSecretCredentialSummary[]>>
  >;
}): SttCapabilityCardModel[] => {
  const models: SttCapabilityCardModel[] = [];
  for (const providerId of input.providers) {
    const capability = STT_PROVIDER_CAPABILITIES[providerId];
    if (!capability) {
      continue;
    }
    for (const service of capability.services) {
      const serviceBindings = input.bindings.filter(
        binding =>
          binding.domain === 'stt' &&
          binding.providerId === providerId &&
          binding.serviceId === service.serviceId &&
          isCapabilityBindingUsable(binding)
      );
      if (serviceBindings.length === 0) {
        continue;
      }

      const byokGroups = new Map<string, CapabilityBinding[]>();
      const nonByokBindings: CapabilityBinding[] = [];
      for (const binding of serviceBindings) {
        if (binding.source === 'byok') {
          const groupId = JSON.stringify([
            binding.secretsProfileId,
            binding.credentialId,
          ]);
          const group = byokGroups.get(groupId) ?? [];
          group.push(binding);
          byokGroups.set(groupId, group);
        } else {
          nonByokBindings.push(binding);
        }
      }

      const groups: CapabilityBinding[][] = [];
      if (byokGroups.size === 1) {
        // 中文：只有一套 BYOK 时与 Server/local 合并为一张 Service 卡，来源按钮负责切换。
        groups.push([
          ...Array.from(byokGroups.values())[0],
          ...nonByokBindings,
        ]);
      } else {
        // 中文：多套 BYOK 必须各自成卡，避免点击时猜测用户要用哪套凭据。
        groups.push(...Array.from(byokGroups.values()));
        groups.push(...nonByokBindings.map(binding => [binding]));
      }

      for (const group of groups) {
        const selectedBinding = group.find(
          binding => binding.bindingId === input.selection?.bindingId
        );
        const preferredByokBinding =
          (selectedBinding?.source === 'byok' ? selectedBinding : null) ??
          group.find(binding => binding.source === 'byok');
        const bindingIdBySource = Object.fromEntries(
          group.map(binding => [binding.source, binding.bindingId])
        ) as Partial<Record<SttProviderSource, string>>;
        if (preferredByokBinding) {
          bindingIdBySource.byok = preferredByokBinding.bindingId;
        }
        const preferredSource = selectedBinding?.source ?? group[0].source;
        const source = bindingIdBySource[preferredSource]
          ? preferredSource
          : group[0].source;
        const secretsProfileId = preferredByokBinding?.secretsProfileId;
        const credentialId = preferredByokBinding?.credentialId;
        const credentialSummary = resolveCredentialSummaryPresentation({
          providerId,
          credentialId,
          summaries: input.byokCredentialSummariesByProvider?.[providerId],
        });
        models.push({
          providerId,
          service,
          source,
          bindingId: bindingIdBySource[source] ?? group[0].bindingId,
          bindingIdBySource,
          credentialLabel: credentialSummary.cardLabel,
          credentialDisplayName: credentialSummary.editableLabel,
          secretsProfileId: secretsProfileId ?? null,
          credentialId: credentialId ?? null,
          isSelected: Boolean(selectedBinding),
          sourceCapabilities: {
            local: Boolean(bindingIdBySource.local),
            byok: Boolean(bindingIdBySource.byok),
            server: Boolean(bindingIdBySource.server),
          },
        });
      }
    }
  }
  return models;
};

export type SttProviderSectionProps = CardSurfaceClassNames & {
  text: AvailableText;
  sttAvailableProviders: SttProviderId[];
  /** 中文：当前设置单例中的有效 STT 能力绑定；生产页面以它生成可选卡片。 */
  sttCapabilityBindings?: readonly CapabilityBinding[];
  /** 中文：设置单例冻结的 STT 选择；卡片选中态只由该绑定决定。 */
  sttCapabilitySelection?: CapabilitySelection | null;
  /** 中文：所有 Provider 共用安全存储返回的非敏感凭据摘要。 */
  byokCredentialSummariesByProvider?: Readonly<
    Partial<Record<string, readonly ByokSecretCredentialSummary[]>>
  >;
  sttMacosAuthStatus?: MacosSttAuthorizationStatus | null;
  sttMacosAuthErrorCode?: string | null;
  sttSwitchLocked: boolean;
  sttLastValidatedAt: Partial<Record<SttProviderId, number | null>>;
  sttProviderHealth?: Partial<Record<SttProviderId, ProviderHealthState>>;
  /** 中文：用户选择 Provider 下具体 Service 时的唯一 UI 回调。 */
  onSttServiceChange?: (
    providerId: SttProviderId,
    serviceId: string,
    source?: SttProviderSource,
    bindingId?: string
  ) => void;
  /** 中文：编辑卡片 Binding 精确引用的 STT BYOK 凭据档案。 */
  /** 中文：STT BYOK 卡片统一调用设置页凭据编辑入口。 */
  onByokCredentialEdit?: (target: ByokCredentialEditTarget) => Promise<boolean>;
  /** 中文：移除指定 Service 的所有 BYOK 绑定，不触碰 Server/local。 */
  onSttProviderRemove: (
    providerId: SttProviderId,
    serviceId: string
  ) => void | Promise<void>;
  onSttProviderRevalidate?: (providerId: SttProviderId) => void | Promise<void>;
  onRequestSttMacosAuthStatus?: () => void;
};

/**
 * Renders STT provider cards with macOS auth status and provider selection.
 */
export const SttProviderSection = (
  props: SttProviderSectionProps
): ReactNode[] | null => {
  const {
    text,
    sttAvailableProviders,
    sttCapabilityBindings,
    sttCapabilitySelection,
    byokCredentialSummariesByProvider,
    sttMacosAuthStatus,
    sttMacosAuthErrorCode,
    sttSwitchLocked,
    sttLastValidatedAt,
    sttProviderHealth,
    onSttServiceChange,
    onByokCredentialEdit,
    onSttProviderRemove,
    onSttProviderRevalidate,
    onRequestSttMacosAuthStatus,
    availableCardBase,
    availableCardSelected,
    availableCardError,
  } = props;

  if (sttAvailableProviders.length === 0) {
    return null;
  }

  if (sttCapabilityBindings) {
    return resolveSttBindingCardModels({
      providers: sttAvailableProviders,
      bindings: sttCapabilityBindings,
      selection: sttCapabilitySelection,
      byokCredentialSummariesByProvider,
    }).map(model => (
      <SttProviderCard
        key={model.bindingId}
        providerId={model.providerId}
        service={model.service}
        bindingId={model.bindingId}
        bindingIdBySource={model.bindingIdBySource}
        credentialLabel={model.credentialLabel}
        credentialDisplayName={model.credentialDisplayName}
        secretsProfileId={model.secretsProfileId}
        credentialId={model.credentialId}
        text={text}
        isSelected={model.isSelected}
        source={model.source}
        sourceCapabilities={model.sourceCapabilities}
        macosAuthStatus={sttMacosAuthStatus}
        macosAuthErrorCode={sttMacosAuthErrorCode}
        selectionLocked={sttSwitchLocked}
        selectionLockedHint={text.sttSwitchLockedHint}
        lastValidatedAt={sttLastValidatedAt[model.providerId] ?? null}
        health={sttProviderHealth?.[model.providerId] ?? null}
        availableCardBase={availableCardBase}
        availableCardSelected={availableCardSelected}
        availableCardError={availableCardError}
        onServiceSelect={
          onSttServiceChange ??
          // 中文：正式能力卡缺少唯一选择接线时必须暴露配置错误，不能静默吞掉点击。
          (() => {
            throw new Error('stt_capability_selection_handler_missing');
          })
        }
        onCredentialEdit={onByokCredentialEdit}
        onRequestMacosAuthStatus={
          onRequestSttMacosAuthStatus ?? (() => undefined)
        }
        onRemove={onSttProviderRemove}
        onRevalidate={onSttProviderRevalidate}
      />
    ));
  }

  return [];
};
