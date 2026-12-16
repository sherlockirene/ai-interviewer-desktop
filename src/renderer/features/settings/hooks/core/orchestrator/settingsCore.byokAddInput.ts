// Input composer for the unified BYOK settings hook.
import type { AiProviderId } from 'shared/ai/types';
import { normalizeDashScopeNativeBaseUrl } from 'shared/providers/dashScopeBaseUrl';
import type { useSettingsByok } from '../byok/useSettingsByok';

type BuildCoreByokAddStateInputResult = Parameters<typeof useSettingsByok>[0];

type BuildCoreByokAddStateInputArgs = {
  currentOllamaBaseUrl: string;
  /** 当前 OpenAI 运行时地址，作为 BYOK 表单的初始草稿。 */
  initialOpenAiBaseUrl: string;
  providerConfigs: {
    volcengine?: { baseUrl?: string };
    aliyun?: { baseUrl?: string };
  };
  providerValidation: BuildCoreByokAddStateInputResult['providerValidation'];
  sttValidation: BuildCoreByokAddStateInputResult['sttValidation'];
  setProviderRuntimeConfigField: (
    providerId: AiProviderId,
    field: 'baseUrl',
    value: string
  ) => void;
  bumpByokKeysRefreshNonce: () => void;
};

export const buildCoreByokAddStateInput = (
  input: BuildCoreByokAddStateInputArgs
): BuildCoreByokAddStateInputResult => ({
  initialOllamaBaseUrl: input.currentOllamaBaseUrl,
  initialOpenAiBaseUrl: input.initialOpenAiBaseUrl,
  initialVolcengineBaseUrl:
    input.providerConfigs.volcengine?.baseUrl ??
    'https://ark.cn-beijing.volces.com/api/v3',
  initialAliyunBaseUrl: normalizeDashScopeNativeBaseUrl(
    input.providerConfigs.aliyun?.baseUrl ??
      'https://dashscope.aliyuncs.com/api/v1'
  ),
  providerValidation: input.providerValidation,
  sttValidation: input.sttValidation,
  setProviderRuntimeConfigField: input.setProviderRuntimeConfigField,
  onByokKeysRefresh: input.bumpByokKeysRefreshNonce,
});
