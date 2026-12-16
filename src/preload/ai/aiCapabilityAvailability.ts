import type { AiCapabilityAvailabilitySnapshot } from 'shared/ai/capabilityAvailability';
import type { AiCapabilityRuntime } from './aiCapabilityRuntime';

/** 中文：Renderer 可查询的运行时能力目录入口；只返回可序列化快照。 */
export type AiCapabilityAvailabilityAPI = Readonly<{
  /** 中文：读取当前应用实例已经装配的可执行能力键。 */
  getSnapshot: () => AiCapabilityAvailabilitySnapshot;
}>;

/** 中文：从应用唯一 Runtime Registry 生成一次能力可用性快照。 */
export const createAiCapabilityAvailabilitySnapshot = (
  /** 中文：本次应用实例的各能力专属 Registry。 */
  runtime: Pick<
    AiCapabilityRuntime,
    | 'llmProviderRegistry'
    | 'embeddingProviderRegistry'
    | 'sttProviderRegistry'
    | 'ocrProviderRegistry'
  > &
    Partial<Pick<AiCapabilityRuntime, 'ttsProviderRegistry'>>
): AiCapabilityAvailabilitySnapshot =>
  Object.freeze({
    providersByDomain: Object.freeze({
      /** 中文：LLM Registry 中真实注册的 Provider。 */
      ai: Object.freeze([...runtime.llmProviderRegistry.list()]),
      /** 中文：Embedding Registry 中真实注册的 Provider。 */
      embedding: Object.freeze([...runtime.embeddingProviderRegistry.list()]),
      /** 中文：OCR Registry 中真实注册的 Provider。 */
      ocr: Object.freeze([...runtime.ocrProviderRegistry.list()]),
    }),
    /** 中文：STT Registry 中真实注册的 Provider + Service。 */
    sttServiceKeys: Object.freeze([...runtime.sttProviderRegistry.list()]),
    ...(runtime.ttsProviderRegistry
      ? {
          ttsServiceKeys: Object.freeze([
            ...runtime.ttsProviderRegistry.list(),
          ]),
        }
      : {}),
  });

/** 中文：创建供 Renderer 查询的能力目录 API，不暴露 Registry 实例或 Provider。 */
export const createAiCapabilityAvailabilityAPI = (
  /** 中文：本次应用实例的能力运行时。 */
  runtime: Pick<
    AiCapabilityRuntime,
    | 'llmProviderRegistry'
    | 'embeddingProviderRegistry'
    | 'sttProviderRegistry'
    | 'ocrProviderRegistry'
  > &
    Partial<Pick<AiCapabilityRuntime, 'ttsProviderRegistry'>>
): AiCapabilityAvailabilityAPI => ({
  getSnapshot: () => createAiCapabilityAvailabilitySnapshot(runtime),
});
