import type { ModelCatalogsByDomain } from 'shared/capabilities/modelCatalog';
import { supportsTtsModel } from 'shared/tts/serviceModelSupport';
import type { ProviderTtsServiceManifest } from './types';

/** 中文：Provider 声明的模型目录分域规则；协议格式与能力域分类分开。 */
export type ProviderModelCatalogResolver =
  | 'openai'
  | 'ollama'
  | 'dashscope'
  | 'embedding-name';

/** 中文：OpenAI-compatible /models 响应中的模型能力分类。 */
export const classifyOpenAiModelCapability = (
  modelId: string
): 'text' | 'embedding' | 'stt' | 'tts' | 'ocr' | 'other' => {
  const normalized = modelId.trim().toLowerCase();
  if (!normalized) {
    return 'other';
  }
  if (
    normalized.includes('text-embedding') ||
    normalized.includes('embedding')
  ) {
    return 'embedding';
  }
  if (/^(tts-\d|gpt-.*-tts(?:$|-))/.test(normalized)) {
    return 'tts';
  }
  if (
    ['transcribe', 'whisper'].some(fragment => normalized.includes(fragment))
  ) {
    return 'stt';
  }
  if (normalized.includes('vision') || normalized.includes('ocr')) {
    return 'ocr';
  }
  if (
    ['gpt-', 'o1', 'o3', 'o4', 'chatgpt', 'gpt5', 'gpt-5'].some(fragment =>
      normalized.includes(fragment)
    )
  ) {
    return 'text';
  }
  return 'other';
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const resolveOllamaCatalogs = (
  payload: unknown,
  models: string[]
): ModelCatalogsByDomain => {
  const records =
    isRecord(payload) && Array.isArray(payload.models) ? payload.models : [];
  const byName = new Map<string, string[]>();
  for (const item of records) {
    if (!isRecord(item) || typeof item.name !== 'string') {
      continue;
    }
    byName.set(
      item.name,
      Array.isArray(item.capabilities)
        ? item.capabilities.filter(
            (capability): capability is string => typeof capability === 'string'
          )
        : []
    );
  }

  const ai: string[] = [];
  const embedding: string[] = [];
  const tts: string[] = [];
  for (const model of models) {
    const capabilities = byName.get(model) ?? [];
    if (capabilities.includes('completion')) {
      ai.push(model);
    }
    if (capabilities.includes('embedding')) {
      embedding.push(model);
    }
    if (capabilities.length === 0) {
      // 中文：旧版 Ollama 未返回能力标签时，仅以命名约定作有限兜底。
      if (model.toLowerCase().includes('embed')) {
        embedding.push(model);
      } else {
        ai.push(model);
      }
    }
  }
  return { ai, embedding, ...(tts.length ? { tts } : {}) };
};

/** 中文：按 DashScope 每个模型返回的 capabilities 元数据划分能力域。 */
const resolveDashScopeCatalogs = (
  /** 中文：当前分页的 DashScope 原始模型目录响应。 */
  payload: unknown,
  /** 中文：当前分页已解析出的模型 ID，保留 Provider 返回顺序。 */
  models: string[]
): ModelCatalogsByDomain => {
  const output =
    isRecord(payload) && isRecord(payload.output) ? payload.output : null;
  const records = output && Array.isArray(output.models) ? output.models : [];
  const capabilitiesByModel = new Map<string, Set<string>>();
  for (const item of records) {
    if (
      !isRecord(item) ||
      typeof item.model !== 'string' ||
      !Array.isArray(item.capabilities)
    ) {
      continue;
    }
    capabilitiesByModel.set(
      item.model,
      new Set(
        item.capabilities.filter(
          (capability): capability is string => typeof capability === 'string'
        )
      )
    );
  }

  const ai: string[] = [];
  const embedding: string[] = [];
  const tts: string[] = [];
  for (const model of models) {
    const capabilities = capabilitiesByModel.get(model);
    if (!capabilities) {
      continue;
    }
    if (
      capabilities.has('TTS') ||
      capabilities.has('Realtime-Text-to-Speech')
    ) {
      tts.push(model);
    }
    if (capabilities.has('TG')) {
      ai.push(model);
    }
    if (capabilities.has('TR') || capabilities.has('ME')) {
      embedding.push(model);
    }
  }
  return { ai, embedding, ...(tts.length ? { tts } : {}) };
};

/** 中文：协议解析与能力分域共用的目录输入，保持 Manifest 声明完整。 */
type ProviderModelCatalogInput = {
  /** 中文：Provider 清单声明的目录分域规则。 */
  resolver: ProviderModelCatalogResolver;
  /** 中文：模型列表接口的原始响应，仅供需要能力元数据的 Adapter 读取。 */
  payload: unknown;
  /** 中文：Provider 协议解析器抽取的模型 ID，顺序与接口结果一致。 */
  models: string[];
  /** 中文：Manifest 允许发布目录的能力域；缺省时兼容既有协议分类。 */
  modelDomains?: readonly ('ai' | 'embedding' | 'tts')[];
  /** 中文：Manifest 声明可执行的 TTS 服务；声明后仅发布匹配模型。 */
  ttsServices?: readonly ProviderTtsServiceManifest[];
};

/** 中文：先按响应协议读取能力信息，保留原有协议兼容规则。 */
const resolveProtocolModelCatalogs = (
  /** 中文：当前分页响应及其解析规则。 */
  input: ProviderModelCatalogInput
): ModelCatalogsByDomain => {
  if (input.resolver === 'ollama') {
    return resolveOllamaCatalogs(input.payload, input.models);
  }
  if (input.resolver === 'dashscope') {
    return resolveDashScopeCatalogs(input.payload, input.models);
  }

  const ai: string[] = [];
  const embedding: string[] = [];
  const tts: string[] = [];
  for (const model of input.models) {
    if (input.resolver === 'openai') {
      const capability = classifyOpenAiModelCapability(model);
      if (capability === 'tts') {
        tts.push(model);
      } else if (capability === 'embedding') {
        embedding.push(model);
      } else if (capability === 'text' || capability === 'other') {
        ai.push(model);
      }
    } else if (model.toLowerCase().includes('embed')) {
      embedding.push(model);
    } else {
      ai.push(model);
    }
  }
  return { ai, embedding, ...(tts.length ? { tts } : {}) };
};

/** 中文：服务声明决定模型归属，协议解析只负责识别响应格式及显式能力元数据。 */
export const resolveProviderModelCatalogs = (
  /** 中文：同一份 Manifest 的模型域、服务规则与当前协议响应。 */
  input: ProviderModelCatalogInput
): ModelCatalogsByDomain => {
  const parsed = resolveProtocolModelCatalogs(input);
  const declaredSpeechModels = new Set(
    input.models.filter(model =>
      input.ttsServices?.some(service => supportsTtsModel(service, model))
    )
  );
  const allowsDomain = (
    /** 中文：本次准备发布目录的能力域。 */
    domain: 'ai' | 'embedding' | 'tts'
  ) => !input.modelDomains || input.modelDomains.includes(domain);
  // 中文：语音规则优先于名称兜底；协议显式声明双用途时保留两个能力域。
  const hasExplicitDomain = (
    /** 中文：同时匹配语音服务的模型 ID。 */
    model: string,
    /** 中文：要保留的显式非语音能力域。 */
    domain: 'ai' | 'embedding'
  ) => {
    if (input.resolver === 'dashscope') return true;
    if (input.resolver !== 'ollama' || !isRecord(input.payload)) return false;
    const records = Array.isArray(input.payload.models)
      ? input.payload.models
      : [];
    return records.some(
      item =>
        isRecord(item) &&
        item.name === model &&
        Array.isArray(item.capabilities) &&
        item.capabilities.includes(domain === 'ai' ? 'completion' : 'embedding')
    );
  };
  const filterDomain = (
    /** 中文：过滤名称兜底、按声明发布的能力域。 */
    domain: 'ai' | 'embedding'
  ) =>
    allowsDomain(domain)
      ? (parsed[domain] ?? []).filter(
          model =>
            !declaredSpeechModels.has(model) || hasExplicitDomain(model, domain)
        )
      : [];
  const tts = allowsDomain('tts')
    ? input.ttsServices
      ? [...declaredSpeechModels]
      : (parsed.tts ?? [])
    : [];
  return {
    ai: filterDomain('ai'),
    embedding: filterDomain('embedding'),
    ...(tts.length ? { tts } : {}),
  };
};
