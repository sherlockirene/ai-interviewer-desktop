// 中文：模型列表协议元数据转换，不请求网络、不选择路由。
import type {
  AuthModelCapabilities,
  AuthModelCapability,
} from 'shared/auth/types';
import type { ProviderModelCatalogResolver } from './modelCatalogResolver';

/** 中文：把列表元数据转成统一能力；未声明字段保持未知。 */
export const resolveModelListCapabilities = (
  /** 中文：Provider 声明的列表协议。 */
  resolver: ProviderModelCatalogResolver | undefined,
  /** 中文：当前分页原始模型响应。 */
  payload: unknown
): AuthModelCapabilities => {
  if (!isRecord(payload)) return {};
  const dashscope = resolver === 'dashscope';
  const output = isRecord(payload.output) ? payload.output : {};
  const records = dashscope
    ? output.models
    : resolver === 'openai'
      ? payload.data
      : undefined;
  if (!Array.isArray(records)) return {};
  const capabilities: AuthModelCapabilities = {};
  for (const record of records) {
    if (!isRecord(record)) continue;
    const id = dashscope ? record.model : record.id;
    if (typeof id !== 'string' || !id.trim()) continue;
    const info =
      dashscope && isRecord(record.model_info) ? record.model_info : record;
    const contextWindowTokens = positiveInteger(info.context_window);
    const maxOutputTokens = positiveInteger(info.max_output_tokens);
    const metadata = isRecord(record.inference_metadata)
      ? record.inference_metadata
      : {};
    const rawModalities = dashscope
      ? metadata.request_modality
      : record.input_modalities;
    const inputModalities = Array.isArray(rawModalities)
      ? [
          ...new Set(
            rawModalities
              .filter((value): value is string => typeof value === 'string')
              .map(value => value.toLowerCase())
              .filter(
                (value): value is 'text' | 'image' =>
                  value === 'text' || value === 'image'
              )
          ),
        ]
      : [];
    const reasoning: NonNullable<AuthModelCapability['reasoning']> = {};
    if (
      dashscope &&
      Array.isArray(record.capabilities) &&
      record.capabilities.includes('Reasoning')
    )
      reasoning.available = true;
    const maxBudgetTokens = positiveInteger(info.max_reasoning_tokens);
    const reasoningOutput = positiveInteger(info.reasoning_max_output_tokens);
    if (maxBudgetTokens !== undefined)
      reasoning.maxBudgetTokens = maxBudgetTokens;
    if (reasoningOutput !== undefined)
      reasoning.maxOutputTokens = reasoningOutput;
    const effort = isRecord(record.effort) ? record.effort : {};
    const efforts = Array.isArray(effort.supported_levels)
      ? [...new Set(effort.supported_levels.filter(isEffort))]
      : [];
    if (efforts.length) {
      reasoning.supported = true;
      reasoning.efforts = efforts;
      if (
        isEffort(effort.default_level) &&
        efforts.includes(effort.default_level)
      ) {
        reasoning.defaultEffort = effort.default_level;
      }
    }
    const capability: AuthModelCapability = {
      ...(contextWindowTokens !== undefined ? { contextWindowTokens } : {}),
      ...(maxOutputTokens !== undefined ? { maxOutputTokens } : {}),
      ...(inputModalities.length ? { inputModalities } : {}),
      ...(Object.keys(reasoning).length ? { reasoning } : {}),
    };
    if (Object.keys(capability).length) capabilities[id] = capability;
  }
  return capabilities;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
/** 中文：模型声明必须是正的安全整数，不能截断或接受字符串。 */
const positiveInteger = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0
    ? value
    : undefined;
const isEffort = (value: unknown): value is 'low' | 'medium' | 'high' | 'max' =>
  value === 'low' || value === 'medium' || value === 'high' || value === 'max';
