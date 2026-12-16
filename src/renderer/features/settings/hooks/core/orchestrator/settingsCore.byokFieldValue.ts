// BYOK add field-value derivation and field-change routing helpers.
import type { ByokAddFieldBindingKey } from 'renderer/features/settings/model/settingsProviderUiRegistry';
import { normalizeDashScopeNativeBaseUrl } from 'shared/providers/dashScopeBaseUrl';

type ProviderConfig = {
  /** 中文：无需密钥的 Provider API 地址默认值。 */
  baseUrl?: string;
};

type BuildByokAddFieldValuesInput = {
  /** 中文：当前已验证 OpenAI 地址，仅作为该输入框的默认值。 */
  currentOpenAiBaseUrl: string;
  /** 中文：当前表单暂存的各 Provider 明文字段，不进入设置持久化。 */
  byokAddDraftFieldValues: Partial<Record<ByokAddFieldBindingKey, string>>;
  /** 中文：允许复用的非敏感 Provider 地址配置。 */
  providerConfigs: {
    volcengine?: ProviderConfig;
    aliyun?: ProviderConfig;
  };
};

export const buildByokAddFieldValues = (
  /** 中文：用于渲染 BYOK 表单的当前草稿与安全默认值。 */
  input: BuildByokAddFieldValuesInput
): Partial<Record<ByokAddFieldBindingKey, string>> => ({
  // 中文：保留 manifest 新增 Provider 的草稿字段，避免视图派生层再次丢失输入值。
  ...input.byokAddDraftFieldValues,
  // OpenAI 首次录入由 BYOK 草稿持有，只有验证成功后才回写运行时配置。
  'openai.apiKey': input.byokAddDraftFieldValues['openai.apiKey'] ?? '',
  'openai.baseUrl':
    input.byokAddDraftFieldValues['openai.baseUrl'] ??
    input.currentOpenAiBaseUrl,
  'ollama.apiKey': input.byokAddDraftFieldValues['ollama.apiKey'] ?? '',
  'ollama.baseUrl': input.byokAddDraftFieldValues['ollama.baseUrl'] || '',
  'volcengine.apiKey': input.byokAddDraftFieldValues['volcengine.apiKey'] ?? '',
  'volcengine.baseUrl':
    input.byokAddDraftFieldValues['volcengine.baseUrl'] ||
    input.providerConfigs.volcengine?.baseUrl ||
    'https://ark.cn-beijing.volces.com/api/v3',
  'aliyun.apiKey': input.byokAddDraftFieldValues['aliyun.apiKey'] ?? '',
  'aliyun.baseUrl': normalizeDashScopeNativeBaseUrl(
    input.byokAddDraftFieldValues['aliyun.baseUrl'] ||
      'https://dashscope.aliyuncs.com/api/v1'
  ),
  // 中文：STT 明文凭据只取当前 BYOK 表单草稿，不与 Provider 全局字段双写。
  'tencent.secretId': input.byokAddDraftFieldValues['tencent.secretId'] ?? '',
  'tencent.secretKey': input.byokAddDraftFieldValues['tencent.secretKey'] ?? '',
  'tencent.appId': input.byokAddDraftFieldValues['tencent.appId'] ?? '',
});
