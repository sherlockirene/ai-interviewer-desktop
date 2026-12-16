import {
  STT_PROVIDER_CAPABILITIES,
} from 'shared/stt/providerCapabilities';
import type { SttProviderId } from 'shared/stt/types';
import type { AvailableText } from '../../../../types/SettingsProviderSection.types';

/** 中文：解析设置页 STT Provider 展示名称所需的最小文本输入。 */
type SttProviderDisplayText = Pick<AvailableText, 'sttProviders'>;

/**
 * 中文：按“本地化名称 → 能力目录名称 → Provider 标识”解析非空名称。
 *
 * 动态 Server Provider 可能尚未进入本地化字典，因此不能让 undefined
 * 直接进入 JSX；Provider 标识是最后的稳定诊断兜底。
 */
export const resolveSttProviderDisplayName = (
  /** 中文：设置目录返回的 STT Provider 标识。 */
  providerId: SttProviderId,
  /** 中文：设置页当前语言对应的 Provider 文案。 */
  text: SttProviderDisplayText
): string => {
  const localizedName = text.sttProviders[providerId]?.trim();
  if (localizedName) {
    return localizedName;
  }

  const capabilityName = STT_PROVIDER_CAPABILITIES[providerId]?.displayName;
  if (capabilityName?.trim()) {
    return capabilityName.trim();
  }

  return providerId;
};
