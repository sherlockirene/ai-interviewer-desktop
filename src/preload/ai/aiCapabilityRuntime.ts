import {
  TTS_SERVICE_CAPABILITIES,
  type TtsServiceCapability,
} from 'shared/tts/providerCapabilities';
import {
  type OcrProviderRegistry,
  type OcrProviderRuntimeRegistration,
  createOcrProviderRegistry,
} from '../ocr/ocrExecution';
import { createSttRuntimeProviderRegistry } from '../stt/api/sttRuntimeRegistry';
import {
  type AiCapabilityProviderPackage,
  createBuiltinAiCapabilityProviderPackages,
} from './aiCapabilityProviderPackages';
import {
  type AiProviderRegistry,
  type AiProviderRuntimeRegistration,
  createAiProviderRegistry,
} from './core/providerRegistry';
import {
  type EmbeddingProviderRegistry,
  type EmbeddingProviderRuntimeRegistration,
  createEmbeddingProviderRegistry,
} from './request/embedding/embeddingProviderRegistry';
import type { SttServerExecutionOptions } from './request/stt/sttExecutionTypes';
import type { SttProviderRuntimeRegistration } from './request/stt/sttProviderRegistry';
import type { TtsProviderAdapter } from './request/tts/ttsProviderAdapter';
import {
  type TtsProviderRegistry,
  createTtsProviderRegistry,
} from './request/tts/ttsProviderRegistry';

/** 中文：一次 Preload 应用实例内所有 AI 能力共用的运行时依赖集合。 */
export type AiCapabilityRuntime = Readonly<{
  /** 中文：TTS 的 Provider/Service 协议注册表。 */
  ttsProviderRegistry: TtsProviderRegistry;
  /** 中文：LLM 的 Provider 协议注册表。 */
  llmProviderRegistry: AiProviderRegistry;
  /** 中文：Embedding 的 Provider 协议注册表。 */
  embeddingProviderRegistry: EmbeddingProviderRegistry;
  /** 中文：STT 的 Service/Provider 执行注册表。 */
  sttProviderRegistry: ReturnType<typeof createSttRuntimeProviderRegistry>;
  /** 中文：OCR 的 Provider 执行注册表。 */
  ocrProviderRegistry: OcrProviderRegistry;
}>;

export type { AiCapabilityProviderPackage } from './aiCapabilityProviderPackages';
export { createBuiltinAiCapabilityProviderPackages } from './aiCapabilityProviderPackages';

/** 中文：Preload 装配根可传入的能力扩展，默认生产注册保持不变。 */
export type CreateAiCapabilityRuntimeOptions = {
  /** 中文：测试、开发宿主或未来插件追加的多能力 ProviderPackage。 */
  additionalProviderPackages?: readonly AiCapabilityProviderPackage[];
  /** 中文：与追加 TTS Adapter 一一对应的服务声明；缺项或多项均在装配时拒绝。 */
  additionalTtsServiceCapabilities?: readonly TtsServiceCapability[];
  /** 中文：内置 STT Server 长会话使用的公共控制面配置快照。 */
  sttServerExecutionOptions?: SttServerExecutionOptions;
};

const normalizeProviderPackageId = (value: string): string =>
  value.trim().toLowerCase();

const resolvePackageRegistrations = <TEntry>(
  /** 中文：本次应用实例的多能力 ProviderPackage 列表。 */
  packages: readonly AiCapabilityProviderPackage[],
  /** 中文：要拆入的能力字段。 */
  capability: 'llm' | 'embedding' | 'stt' | 'ocr' | 'tts'
): readonly { providerId: string; entry: TEntry }[] =>
  packages.flatMap(providerPackage => {
    const entry = providerPackage[capability] as TEntry | undefined;
    return entry
      ? [
          {
            providerId: normalizeProviderPackageId(providerPackage.providerId),
            entry,
          },
        ]
      : [];
  });

/**
 * 中文：创建一次应用实例唯一的 AI 能力运行时。
 *
 * 该函数只负责依赖装配；设置解析、请求执行和业务结果处理仍由各自边界负责。
 */
export const createAiCapabilityRuntime = (
  /** 中文：本次应用实例的能力扩展注册项。 */
  options: CreateAiCapabilityRuntimeOptions = {}
): AiCapabilityRuntime => {
  const providerPackages = [
    ...createBuiltinAiCapabilityProviderPackages({
      sttServerExecutionOptions: options.sttServerExecutionOptions,
    }),
    ...(options.additionalProviderPackages ?? []),
  ];
  const packageIds = new Set<string>();
  for (const providerPackage of providerPackages) {
    const providerId = normalizeProviderPackageId(providerPackage.providerId);
    if (!providerId) {
      throw new Error('ai_capability_provider_package_id_cannot_be_empty');
    }
    if (packageIds.has(providerId)) {
      throw new Error(`duplicate_ai_capability_provider_package:${providerId}`);
    }
    packageIds.add(providerId);
  }

  const llmProviderRegistry = createAiProviderRegistry({
    providerRegistrations: resolvePackageRegistrations<
      AiProviderRuntimeRegistration['entry']
    >(providerPackages, 'llm'),
  });
  const embeddingProviderRegistry = createEmbeddingProviderRegistry({
    providerRegistrations: resolvePackageRegistrations<
      EmbeddingProviderRuntimeRegistration['entry']
    >(providerPackages, 'embedding'),
  });
  const sttProviderRegistry = createSttRuntimeProviderRegistry({
    providerRegistrations: resolvePackageRegistrations<
      SttProviderRuntimeRegistration['entry']
    >(providerPackages, 'stt'),
  });
  const ocrProviderRegistry = createOcrProviderRegistry({
    providerRegistrations: resolvePackageRegistrations<
      OcrProviderRuntimeRegistration['entry']
    >(providerPackages, 'ocr'),
  });

  const ttsAdapters = resolvePackageRegistrations<
    readonly TtsProviderAdapter[]
  >(providerPackages, 'tts').flatMap(({ providerId, entry }) =>
    entry.map(adapter => {
      if (adapter.providerId !== providerId)
        throw new Error('tts_adapter_provider_mismatch');
      return adapter;
    })
  );
  const ttsProviderRegistry = createTtsProviderRegistry(ttsAdapters, [
    ...TTS_SERVICE_CAPABILITIES,
    ...(options.additionalTtsServiceCapabilities ?? []),
  ]);
  return Object.freeze({
    ttsProviderRegistry,
    /** 中文：LLM、Embedding、STT、OCR 各自保留能力专属协议注册表。 */
    llmProviderRegistry,
    embeddingProviderRegistry,
    sttProviderRegistry,
    ocrProviderRegistry,
  });
};
