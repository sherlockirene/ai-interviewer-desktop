/** 中文：各能力运行时真正注册、可以被执行的 Provider 或 Service 键。 */
export type AiCapabilityAvailabilitySnapshot = Readonly<{
  /** 中文：LLM、Embedding、OCR 按 Provider 标识列出的可执行键。 */
  providersByDomain: Readonly<{
    /** 中文：LLM Registry 中真实注册的 Provider。 */
    ai: readonly string[];
    /** 中文：Embedding Registry 中真实注册的 Provider。 */
    embedding: readonly string[];
    /** 中文：OCR Registry 中真实注册的 Provider。 */
    ocr: readonly string[];
  }>;
  /** 中文：STT 按 Provider + Service 复合标识列出的可执行键。 */
  sttServiceKeys: readonly string[];
  /** 中文：TTS 按 Provider + Service 复合标识列出；旧桥接可缺省。 */
  ttsServiceKeys?: readonly string[];
}>;
