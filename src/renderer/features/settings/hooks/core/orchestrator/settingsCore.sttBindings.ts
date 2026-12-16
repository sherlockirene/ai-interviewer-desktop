// STT callback bindings for settings core view-model mapping.
import {
  isCapabilityBindingUsable,
  type CapabilityBinding,
} from 'shared/capabilities/capabilitySelection';
import type { SttProviderId } from 'shared/stt/types';
import type { SttProviderSource } from 'renderer/store/settings/useSettingsStore';
import { reportCapabilitySelectionFailure } from 'renderer/application/runtime/bootstrap/notificationRuntime';

type CreateSttSelectionBindingsInput = {
  /** 中文：完整选择写入 Store 后，将当前 STT 选择写入账户记忆。 */
  persistSttSelection: () => Promise<void> | void;
  /** 中文：当前已验证的完整能力绑定；服务卡选择不能自行拼接字段。 */
  capabilityBindingsById?: Record<string, CapabilityBinding>;
  /** 中文：一次性提交 Provider、Service、来源和凭据引用。 */
  setCapabilitySelection?: (selection: {
    /** 中文：本次选择固定属于 STT 能力域。 */
    domain: 'stt';
    /** 中文：已验证的完整能力绑定 ID。 */
    bindingId: string;
  }) => void;
};

export const createSttSelectionBindings = (
  input: CreateSttSelectionBindingsInput
) => ({
  onSttCapabilitySelect: (
    /** 中文：卡片所属的 STT Provider。 */
    providerId: SttProviderId,
    /** 中文：卡片所属的具体 STT Service。 */
    serviceId: string,
    /** 中文：用户在卡片上选择的能力来源。 */
    source?: SttProviderSource,
    /** 中文：卡片绑定的完整能力 ID；多凭据场景必须使用该 ID 消除歧义。 */
    bindingId?: string
  ) => {
    const candidates = Object.values(input.capabilityBindingsById ?? {}).filter(
      item =>
        item.domain === 'stt' &&
        item.providerId === providerId &&
        item.serviceId === serviceId &&
        isCapabilityBindingUsable(item) &&
        (source === undefined || item.source === source)
    );
    const binding = bindingId
      ? input.capabilityBindingsById?.[bindingId]
      : candidates.length === 1
        ? candidates[0]
        : undefined;
    const isBindingMatch =
      binding &&
      binding.domain === 'stt' &&
      binding.providerId === providerId &&
      binding.serviceId === serviceId &&
      isCapabilityBindingUsable(binding) &&
      (source === undefined || binding.source === source);
    if (!isBindingMatch || !input.setCapabilitySelection) {
      // 中文：卡片必须指向已验证绑定；缺失绑定时不写入半套 Provider 状态。
      reportCapabilitySelectionFailure({
        domain: 'stt',
        providerId,
        serviceId,
        source,
      });
      return;
    }
    input.setCapabilitySelection({
      domain: 'stt',
      bindingId: binding.bindingId,
    });
    void input.persistSttSelection();
  },
});
