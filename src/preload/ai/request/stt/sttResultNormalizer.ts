import type {
  SttAudioInput,
  SttProviderResult,
  SttTranscript,
} from 'shared/stt/types';

/** 将任意 STT Provider 原始结果归一化为统一转写领域结果。 */
export const normalizeSttProviderResult = (
  /** 中文：本次 Provider 请求对应的音频输入。 */
  input: SttAudioInput,
  /** 中文：Provider 返回的原始文本、片段和元数据。 */
  result: SttProviderResult
): SttTranscript => {
  const segments = result.segments ?? [];
  const text =
    result.text ??
    segments
      .map(segment => segment.text)
      .join(' ')
      .trim();

  return {
    text,
    segments,
    language: result.language,
    createdAt: result.createdAt ?? Date.now(),
    source: result.source ?? input.source,
  };
};
