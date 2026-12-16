import { createAliyunTtsAdapter } from './request/tts/aliyunTtsAdapter';
import { createLocalTtsAdapter } from './request/tts/localTtsAdapter';
import type { TtsProviderAdapter } from './request/tts/ttsProviderAdapter';
// 中文：内置 AI Provider 能力包的唯一装配来源；不执行请求，也不读取设置。

import { OCR_SERVICE_CAPABILITIES } from 'shared/ocr/providerCapabilities';
import { MainProcessOcrProvider } from '../ocr/mainProcessOcrProvider';
import type { OcrProviderRuntimeRegistration } from '../ocr/ocrExecution';
import { createBuiltinAiProviderRegistrations } from './core/providerRegistry';
import type { AiProviderRuntimeRegistration } from './core/providerRegistry';
import type { EmbeddingProviderRuntimeRegistration } from './request/embedding/embeddingProviderRegistry';
import { createBuiltinEmbeddingProviderRegistrations } from './request/embedding/embeddingProviderRuntimeRegistrations';
import {
  createMacosSttAdapter,
  createMacosSttSessionProviderAdapter,
  createMacosSttStoredAudioProviderAdapter,
} from './request/stt/macosSttAdapter';
import { createSherpaOnnxIpcRuntime } from './request/stt/sherpaOnnxIpcRuntime';
import { createSherpaOnnxSttSessionProviderAdapter } from './request/stt/sherpaOnnxSttAdapter';
import type { SttServerExecutionOptions } from './request/stt/sttExecutionTypes';
import type { SttProviderRuntimeRegistration } from './request/stt/sttProviderRegistry';
import { createBuiltinSttRuntimeRegistrations } from './request/stt/sttProviderRuntimeRegistrations';

/** 中文：一个厂商跨能力的完整运行时能力包；缺少的能力保持未声明。 */
export type AiCapabilityProviderPackage = Readonly<{
  /** 中文：设置和能力目录使用的 Provider 稳定标识。 */
  providerId: string;
  /** 中文：可选的 TTS Service Adapter。 */
  tts?: readonly TtsProviderAdapter[];
  /** 中文：可选的 LLM 运行时 Adapter/配置。 */
  llm?: AiProviderRuntimeRegistration['entry'];
  /** 中文：可选的 Embedding 协议 Adapter。 */
  embedding?: EmbeddingProviderRuntimeRegistration['entry'];
  /** 中文：可选的 STT Provider 下 Service 绑定。 */
  stt?: SttProviderRuntimeRegistration['entry'];
  /** 中文：可选的 OCR 领域 Provider。 */
  ocr?: OcrProviderRuntimeRegistration['entry'];
}>;

/** 中文：构造期间可合并同一 Provider 多种能力的可变内部结构。 */
type MutableProviderPackage = {
  /** 中文：当前能力包的稳定 Provider 标识。 */
  providerId: string;
  /** 中文：当前 Provider 的 TTS Service 实现。 */
  tts?: AiCapabilityProviderPackage['tts'];
  /** 中文：当前 Provider 的 LLM 运行时实现。 */
  llm?: AiCapabilityProviderPackage['llm'];
  /** 中文：当前 Provider 的 Embedding 运行时实现。 */
  embedding?: AiCapabilityProviderPackage['embedding'];
  /** 中文：当前 Provider 的 STT 运行时实现。 */
  stt?: AiCapabilityProviderPackage['stt'];
  /** 中文：当前 Provider 的 OCR 运行时实现。 */
  ocr?: AiCapabilityProviderPackage['ocr'];
};

const normalizeProviderId = (value: string): string =>
  value.trim().toLowerCase();

const getOrCreatePackage = (
  /** 中文：当前内置 Provider 能力包的唯一索引。 */
  packages: Map<string, MutableProviderPackage>,
  /** 中文：需要追加能力的 Provider 标识。 */
  providerId: string
): MutableProviderPackage => {
  const normalizedProviderId = normalizeProviderId(providerId);
  if (!normalizedProviderId) {
    throw new Error('ai_capability_provider_package_id_cannot_be_empty');
  }
  const existing = packages.get(normalizedProviderId);
  if (existing) {
    return existing;
  }
  const providerPackage: MutableProviderPackage = {
    providerId: normalizedProviderId,
  };
  packages.set(normalizedProviderId, providerPackage);
  return providerPackage;
};

const addBuiltinLlmPackages = (
  /** 中文：按 Provider 身份聚合内置能力包。 */
  packages: Map<string, MutableProviderPackage>
): void => {
  for (const registration of createBuiltinAiProviderRegistrations()) {
    getOrCreatePackage(packages, registration.providerId).llm =
      registration.entry;
  }
};

const addBuiltinEmbeddingPackages = (
  /** 中文：按 Provider 身份聚合内置能力包。 */
  packages: Map<string, MutableProviderPackage>
): void => {
  for (const registration of createBuiltinEmbeddingProviderRegistrations()) {
    getOrCreatePackage(packages, registration.providerId).embedding =
      registration.entry;
  }
};

const addBuiltinSttPackages = (
  /** 中文：按 Provider 身份聚合内置能力包。 */
  packages: Map<string, MutableProviderPackage>,
  /** 中文：根装配注入的 Server 控制面配置快照。 */
  options: { serverExecutionOptions?: SttServerExecutionOptions } = {}
): void => {
  /** 中文：macOS 协议绑定只在能力包组装时创建一次。 */
  const macosAdapter = createMacosSttAdapter();
  const macosSessionBinding =
    createMacosSttSessionProviderAdapter(macosAdapter);
  /** 中文：macOS 保存音频使用原生 URL 协议，仍回到公共文件交付边界。 */
  const macosStoredAudioAdapter =
    createMacosSttStoredAudioProviderAdapter(macosAdapter);
  /** 中文：本地 sherpa-onnx 通过主进程 IPC 使用随包模型运行时。 */
  const localSherpaOnnxSessionBinding =
    createSherpaOnnxSttSessionProviderAdapter({
      runtime: createSherpaOnnxIpcRuntime(),
    });
  const registrations = createBuiltinSttRuntimeRegistrations({
    /** 中文：Tencent 实时 Service 复用应用根的公共计费参数。 */
    serverExecutionOptions: options.serverExecutionOptions,
    /** 中文：把 macOS 原生会话实现挂到对应 ProviderPackage。 */
    macos: {
      sessionBinding: macosSessionBinding,
      storedAudioAdapter: macosStoredAudioAdapter,
    },
    /** 中文：将随包模型绑定到自己的 Service，不改变公共 Registry。 */
    localSherpaOnnx: { sessionBinding: localSherpaOnnxSessionBinding },
  });

  for (const registration of registrations) {
    getOrCreatePackage(packages, registration.providerId).stt =
      registration.entry;
  }
};

const addBuiltinOcrPackages = (
  /** 中文：按 Provider 身份聚合内置能力包。 */
  packages: Map<string, MutableProviderPackage>
): void => {
  for(const providerId of new Set(OCR_SERVICE_CAPABILITIES.filter(service=>service.sources.includes('local')).map(service=>service.providerId))) {
    getOrCreatePackage(packages,providerId).ocr={provider:new MainProcessOcrProvider(providerId)};
  }
};

/** 中文：创建所有内置 Provider 的唯一跨能力 package 列表。 */
export const createBuiltinAiCapabilityProviderPackages = (
  options: {
    /** 中文：Server STT 长会话所需的公共控制面配置。 */
    sttServerExecutionOptions?: SttServerExecutionOptions;
  } = {}
): readonly AiCapabilityProviderPackage[] => {
  const packages = new Map<string, MutableProviderPackage>();
  addBuiltinLlmPackages(packages);
  addBuiltinEmbeddingPackages(packages);
  addBuiltinSttPackages(packages, {
    serverExecutionOptions: options.sttServerExecutionOptions,
  });
  addBuiltinOcrPackages(packages);
  getOrCreatePackage(packages, 'aliyun').tts = [createAliyunTtsAdapter()];
  getOrCreatePackage(packages, 'aliyun-mock').tts = [
    createAliyunTtsAdapter(undefined, 'aliyun-mock'),
  ];
  getOrCreatePackage(packages, 'local-kokoro').tts = [createLocalTtsAdapter()];
  return [...packages.values()].map(providerPackage =>
    Object.freeze({ ...providerPackage })
  );
};
