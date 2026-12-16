import type {
  CapabilityDomain,
  SettingsState,
} from 'renderer/store/settings/useSettingsStore';
import type { CapabilitySource } from 'shared/capabilities/capabilitySelection';
import { getCapabilityModelCatalogForBinding } from 'shared/capabilities/modelCatalog';
import {
  resolveBuiltinAiProviderManifest,
  resolveNonAiProviderManifest,
} from 'shared/providers';
// 中文：公共能力失效反馈拥有通知副作用，不拥有选择或凭据状态。
import type { NotificationCenter } from '../notification/core/NotificationCenter';
import { mapErrorToNotification } from '../notification/mappings/shared/notificationMappings';
import {
  hasVerifiedModelCredential,
  resolveModelCatalogIssue,
} from './providerHealthState';

/** 中文：选择失败的安全摘要；不传入密钥或凭据档案。 */
export type CapabilitySelectionFailure = {
  /** 中文：用户操作的能力域。 */
  domain: CapabilityDomain;
  /** 中文：用户操作的服务商，不得改用当前其他服务商。 */
  providerId: string;
  /** 中文：失败的稳定原因，仅用于错误分类。 */
  reason?: string;
  /** 中文：具体服务，区分同一服务商的多个 STT 能力。 */
  serviceId?: string;
  /** 中文：卡片明确指定的来源，优先于展示偏好。 */
  source?: CapabilitySource;
};

/** 中文：公共反馈出口，复用消息映射与设置定位，不修改任何业务状态。 */
export const notifyCapabilitySelectionFailure = (
  /** 中文：已有消息中心，不创建第二份通知状态。 */
  center: NotificationCenter,
  /** 中文：操作时的权威设置快照，仅读取安全路由摘要。 */
  settings: SettingsState,
  /** 中文：用户操作的能力与稳定失败原因。 */
  failure: CapabilitySelectionFailure
): void => {
  const providerName =
    resolveBuiltinAiProviderManifest(failure.providerId)?.ui.displayName ??
    resolveNonAiProviderManifest(failure.providerId)?.ui.displayName ??
    failure.providerId;
  const source =
    failure.source ??
    settings.providerSourceByDomain[failure.domain]?.[failure.providerId];
  const health =
    settings.providerHealthByDomain[failure.domain]?.[failure.providerId];
  const reason =
    failure.reason ??
    (health?.source === source ? health?.code : null) ??
    'provider_source_not_selected';
  const mapped = mapErrorToNotification({
    source: 'ai',
    error: {
      code: 'provider_not_configured',
      reason,
    },
    capabilityContext: {
      domain: failure.domain,
      providerId: failure.providerId,
      providerDisplayName: providerName,
      source,
      ...(failure.serviceId ? { serviceId: failure.serviceId } : {}),
    },
  });
  if (mapped.notification) center.notify({ ...mapped.notification, reason });
};

/** 中文：已选能力自动健康反馈的订阅控制器。 */
export type CapabilityFeedbackBinding = {
  /** 中文：只有认证会话稳定后才允许自动检查 Server 路由。 */
  setServerFeedbackEnabled: (enabled: boolean) => void;
  /** 中文：释放设置 Store 订阅。 */
  dispose: () => void;
};

/** 中文：订阅已选能力失效转换；Server 自动检查须等认证态稳定。 */
export const bindSelectedCapabilityFeedback = (
  /** 中文：权威设置 Store 的只读快照与可释放订阅。 */
  store: Pick<
    typeof import('renderer/store/settings/useSettingsStore').useSettingsStore,
    'getState' | 'subscribe'
  >,
  /** 中文：运行时共享消息中心。 */
  center: NotificationCenter
): CapabilityFeedbackBinding => {
  // 中文：按能力域保存当前失效身份；完整绑定 ID 只用于内存去重，不写入通知。
  const invalidByDomain = new Map<CapabilityDomain, string>();
  // 中文：启动时认证结果尚未确认；BYOK/local 反馈不受此门控影响。
  let serverFeedbackEnabled = false;
  const observe = (settings: SettingsState) => {
    for (const domain of ['ai', 'embedding', 'stt', 'ocr', 'tts'] as const) {
      const selection = settings.capabilitySelectionByDomain[domain];
      const binding =
        selection && settings.capabilityBindingsById[selection.bindingId];
      if (binding?.source === 'server' && !serverFeedbackEnabled) {
        invalidByDomain.delete(domain);
        continue;
      }
      const health =
        binding &&
        settings.providerHealthByDomain[domain]?.[binding.providerId];
      // 中文：目录独立写入也必须被观察；只读取正式绑定对应的精确来源与凭据。
      const modelBinding =
        binding &&
        (domain === 'ai' || domain === 'embedding') &&
        binding.source !== 'local'
          ? binding
          : undefined;
      const catalog = modelBinding
        ? getCapabilityModelCatalogForBinding({
            catalogs: settings.capabilityModelCatalogs,
            binding: modelBinding,
          })
        : undefined;
      const catalogIssue = modelBinding
        ? resolveModelCatalogIssue({
            source: modelBinding.source as 'byok' | 'server',
            selectedModel: selection?.modelId ?? modelBinding.modelId ?? '',
            availableModels: catalog,
          })
        : null;
      // 中文：仅修复旧缺验证状态的误报；实际验证失败和模型失效仍然通知。
      const validationRecovered = Boolean(
        modelBinding &&
          catalog?.includes(selection?.modelId ?? modelBinding.modelId ?? '') &&
          hasVerifiedModelCredential(
            modelBinding,
            Object.values(settings.capabilityBindingsById)
          )
      );
      const reason =
        binding?.validation === 'invalid' &&
        !(
          binding.validationReason === 'validation_required' &&
          validationRecovered
        )
          ? (binding.validationReason ?? 'validation_required')
          : catalogIssue?.code
            ? catalogIssue.code
            : // 中文：STT 汇总可能来自另一服务或凭据，只信任已选 Binding 的独立验证。
              domain !== 'stt' &&
                health?.status === 'invalid' &&
                health.source === binding?.source &&
                !(health.code === 'validation_required' && validationRecovered)
              ? health.code
              : null;
      if (!binding || !reason) {
        invalidByDomain.delete(domain);
        continue;
      }
      const identity = `${binding.bindingId}:${selection?.modelId ?? binding.modelId ?? ''}:${reason}`;
      if (invalidByDomain.get(domain) === identity) continue;
      invalidByDomain.set(domain, identity);
      notifyCapabilitySelectionFailure(center, settings, {
        domain,
        providerId: binding.providerId,
        serviceId: binding.serviceId,
        source: binding.source,
        reason,
      });
    }
  };
  observe(store.getState());
  const unsubscribe = store.subscribe(observe);
  return {
    setServerFeedbackEnabled: enabled => {
      if (serverFeedbackEnabled === enabled) return;
      serverFeedbackEnabled = enabled;
      observe(store.getState());
    },
    dispose: unsubscribe,
  };
};
